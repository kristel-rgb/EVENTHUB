// Lambda que EventBridge Scheduler ejecuta cada 5 minutos.
// Le pide al backend que haga las tareas automáticas
// (cancelar reservaciones sin pago, marcar eventos terminados, etc.).
export const handler = async () => {
    console.log('Tarea programada ejecutada:', new Date().toISOString());

    // Mientras el backend no esté publicado, solo se registra que corrió
    if (!process.env.BACKEND_URL) {
        console.log('Todavía no hay BACKEND_URL, no se llama al backend');
        return { ok: true, backend: false };
    }

    const respuesta = await fetch(`${process.env.BACKEND_URL}/internal/jobs/run`, {
        method: 'POST',
        headers: { 'x-job-secret': process.env.JOB_SECRET }
    });

    console.log('Respuesta del backend:', respuesta.status);

    if (!respuesta.ok) {
        throw new Error(`El backend respondió ${respuesta.status}`);
    }

    return { ok: true, backend: true };
};