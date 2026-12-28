"""Emit a fixed enum only; do not expose private EAS output."""
from pathlib import Path
import re,sys
def classify(raw):
    # Strip ANSI, then match bounded known classes only. Never interpolate raw text.
    text=re.sub(r'\x1b\[[0-9;]*m','',raw).lower()
    if re.search(r'plugin_not_found|failed to resolve plugin|do you have node modules installed|cannot find module|module_not_found',text):return 'PROJECT_DEPENDENCY_MISSING'
    if re.search(r'expo_token|not logged in|unauthenticated|invalid access token|invalid token|authentication failed|401 unauthorized',text):return 'AUTHENTICATION_UNAVAILABLE'
    if re.search(r'forbidden|not authorized|permission denied|access denied|403',text):return 'PROJECT_ACCESS_DENIED'
    if re.search(r'owner of project identified|does not match owner|does not match the .*slug|project config|invalid app config|project not configured',text):return 'PROJECT_CONFIG_MISMATCH'
    if re.search(r'not found|couldn.t find any builds|build does not exist',text):return 'BUILD_OR_PROJECT_NOT_FOUND'
    if re.search(r'enotfound|eai_again|etimedout|econnreset|network error|fetch failed|connection refused|503|502|504',text):return 'NETWORK_OR_SERVICE_UNAVAILABLE'
    if re.search(r'graphql|something went wrong',text):return 'EAS_GRAPHQL_ERROR'
    return 'UNCLASSIFIED_ERROR'
if __name__=='__main__':
    try:
        data='\n'.join(Path(f).read_text(errors='replace')[:262144] for f in sys.argv[1:] if Path(f).is_file())
        print('EAS_QA_REASON='+classify(data))
    except Exception: print('EAS_QA_REASON=UNCLASSIFIED_ERROR')
