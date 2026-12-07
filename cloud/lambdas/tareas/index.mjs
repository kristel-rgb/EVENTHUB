export const handler = async () => {
    console.log('Tarea programada ejecutada:', new Date().toISOString());

    const { BACKEND_URL, JOB_SECRET } = process.env;
    if (!BACKEND_URL) {
        console.log('Todavía no hay BACKEND_URL, no se llama al backend');
        return { ok: true, backend: false };
    }

    if (!JOB_SECRET) {
        throw new Error('JOB_SECRET debe estar configurado');
    }

    const base = BACKEND_URL.replace(/\/+$/, '').replace(/\/api\/v1$/, '');
    const respuesta = await fetch(`${base}/api/v1/internal/jobs/run`, {
        method: 'POST',
        headers: { 'x-job-secret': JOB_SECRET },
        redirect: 'error',
        signal: AbortSignal.timeout(8000)
    });

    if (!respuesta.ok) {
        throw new Error(`El backend respondió ${respuesta.status}`);
    }

    const { finishedEvents } = await respuesta.json();
    console.log('Eventos finalizados:', finishedEvents);
    return { ok: true, backend: true, finishedEvents };
};
