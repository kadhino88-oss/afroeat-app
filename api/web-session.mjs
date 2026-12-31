import gateway from '../server/webSessionGateway.cjs';
// Configure explicit mode and one exact origin or comma-separated exact origin list.
export default {
  async fetch(request) {
    try {
      return await gateway.createGateway({config:gateway.getConfig(process.env,new URL(request.url).origin)})(request);
    } catch(error) {
      const rejected=error?.message==='BFF_REQUEST_ORIGIN';
      return new Response(JSON.stringify({success:false,code:rejected?'BFF_ORIGIN':'BFF_DISABLED'}),{
        status:rejected?403:503, headers:{'Content-Type':'application/json','Cache-Control':'no-store','CDN-Cache-Control':'no-store'}
      });
    }
  },
};
