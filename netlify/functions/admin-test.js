export default async (req) => {
  return new Response('ADMIN DASHBOARD WORKS', {
    status: 200,
    headers: { 'Content-Type': 'text/plain' },
  })
}

export const config = { path: '/api/admin-test' }
