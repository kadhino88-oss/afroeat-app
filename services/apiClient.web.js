import {createTransport} from './webSessionTransport.cjs';
import {shouldLogoutOnUnauthorized} from './apiAuthPolicy';

// All browser API requests are relative to the same-origin BFF. No fallback
// to the direct Bearer API (native continues resolving apiClient.js).
export const webSessionTransport=createTransport();
export const setUnauthorizedHandler=webSessionTransport.setUnauthorizedHandler;
export const isSessionRejectedError=(error,token,endpoint='')=>
  shouldLogoutOnUnauthorized({status:error?.status,token,endpoint});
export const apiRequest=(method,endpoint,options={})=>webSessionTransport.request(method,endpoint,options);
export const apiGet=(endpoint,token=null,options={})=>apiRequest('GET',endpoint,{token,...options});
export const apiPost=(endpoint,body={},token=null,options={})=>apiRequest('POST',endpoint,{body,token,...options});
export const apiPut=(endpoint,body={},token=null,options={})=>apiRequest('PUT',endpoint,{body,token,...options});
export const apiPatch=(endpoint,body={},token=null,options={})=>apiRequest('PATCH',endpoint,{body,token,...options});
export const apiDelete=(endpoint,token=null,options={})=>apiRequest('DELETE',endpoint,{token,...options});
// Current web uploads use JSON/base64. Multipart must be explicitly designed and
// bounded before it can be enabled, not forwarded as untrusted content.
export const apiUpload=async()=>{throw new Error('Téléversement multipart web non disponible.');};
