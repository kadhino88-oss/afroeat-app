'use strict';

// Do not send untrusted free-text messages, arbitrary stack traces, URLs,
// query strings or object IDs. Keep only a bounded error class and allowlisted
// route group / local Expo bundle locations for diagnostic triage.
const ERROR_TYPES = new Set(['Error','TypeError','ReferenceError','SyntaxError','RangeError','URIError','AggregateError']);
const ROUTES = new Set(['auth','admin','restaurant','livraison','account','checkout','cart','explore','place','orders','profile','partner-apply','courier-apply']);
const redactClientError = ({name,stack,path}={}) => {
  const kind = ERROR_TYPES.has(name) ? name : 'Error';
  const segment = typeof path === 'string' ? path.split('/').filter(Boolean)[0] : '';
  const route = ROUTES.has(segment) ? '/'+segment : '/';
  const frames=[];
  if (typeof stack === 'string') {
    // Only locally built hashed JS chunk filenames and numeric line/column.
    const pattern=/(?:\/_expo\/static\/js\/web\/)([A-Za-z0-9_+\[\]-]{1,80}-[0-9a-f]{32}\.js):(\d{1,8}):(\d{1,8})(?=\s|\)|$)/g;
    for (const match of stack.slice(0,8000).matchAll(pattern)) {
      frames.push(match[1]+':'+match[2]+':'+match[3]);
      if (frames.length >= 4) break;
    }
  }
  return {message:kind,stack:frames.join('\n'),path:route};
};
module.exports={redactClientError};
