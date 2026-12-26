import page from './page.html';

const INTERNAL = 'https://gate-content.internal';
const MAX_PDF_BYTES = 8 * 1024 * 1024;
const noStore = { 'Cache-Control': 'private, no-store' };

function unavailable(status = 503) {
    return Response.json({ error: 'Resume is temporarily unavailable' }, { status, headers: noStore });
}

function repository(env) {
    const repo = env.GITHUB_REPO;
    const parts = typeof env.PDF_PATH === 'string' ? env.PDF_PATH.split('/') : [];
    if (
        typeof env.GITHUB_TOKEN !== 'string' || !env.GITHUB_TOKEN ||
        typeof repo !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(repo) ||
        repo.split('/').some(part => part === '.' || part === '..') ||
        !parts.length || parts.some(part => !part || part === '.' || part === '..') ||
        !/\.pdf$/i.test(env.PDF_PATH) ||
        typeof env.GITHUB_REF !== 'string' || !env.GITHUB_REF.trim()
    ) return null;
    return {
        base: 'https://api.github.com/repos/' + repo.split('/').map(encodeURIComponent).join('/'),
        file: '/contents/' + parts.map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(env.GITHUB_REF),
        headers: {
            Authorization: 'Bearer ' + env.GITHUB_TOKEN,
            'User-Agent': 'resume-worker',
            'X-GitHub-Api-Version': '2022-11-28',
        },
    };
}

async function pdf(env) {
    const config = repository(env);
    if (!config) return unavailable();
    const get = (path, accept) => fetch(config.base + path, {
        headers: { ...config.headers, Accept: accept },
        redirect: 'manual',
        cache: 'no-store',
    });
    try {
        const info = await get('', 'application/vnd.github+json');
        if (!info.ok || (await info.json()).private !== true) return unavailable();
        const result = await get(config.file, 'application/vnd.github.raw+json');
        const length = result.headers.get('Content-Length');
        if (result.status !== 200 || !result.body || (length !== null && Number(length) > MAX_PDF_BYTES)) {
            await result.body?.cancel();
            return unavailable(502);
        }
        // Gate validates the actual byte count and %PDF- prefix before returning anything to the browser.
        return new Response(result.body, {
            headers: { ...noStore, 'Content-Type': 'application/pdf' },
        });
    } catch {
        return unavailable(502);
    }
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (url.origin !== INTERNAL || url.search || request.method !== 'GET' ||
            request.headers.has('authorization') || request.headers.has('cookie')) {
            return new Response(null, { status: 404, headers: noStore });
        }
        if (url.pathname === '/private/page') return new Response(page, {
            headers: { ...noStore, 'Content-Type': 'text/html; charset=utf-8' },
        });
        if (url.pathname === '/private/resume.pdf') return pdf(env);
        return new Response(null, { status: 404, headers: noStore });
    },
};