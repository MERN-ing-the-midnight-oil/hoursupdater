import { loginStatus } from '../../../office-tracker/src/routefinderLoginStatus.js';

export async function onRequestGet(context) {
  const env = context.env || {};
  const status = loginStatus({
    user: env.TRANSFINDER_USER,
    password: env.TRANSFINDER_PASSWORD,
    client: env.TRANSFINDER_CLIENT,
  });
  return new Response(JSON.stringify(status), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
