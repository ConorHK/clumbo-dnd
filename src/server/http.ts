export const err = (error: string, status: number) => Response.json({ error }, { status });
