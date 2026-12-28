'use strict';
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');
const domains = ['root','file','database','sharedpref','external','device_root','device_file','device_database','device_sharedpref'];
// All sharedprefs are already excluded; name the vault explicitly too as
// required by Expo's custom-backup guidance and keep Android <=30 / >=31 in sync.
const exclusions = indent => [
  ...domains.map(domain => indent + '<exclude domain="' + domain + '" path="." />'),
  indent + '<exclude domain="sharedpref" path="SecureStore" />',
].join('\n');
const legacyRules = '<?xml version="1.0" encoding="utf-8"?>\n<full-backup-content>\n' + exclusions('  ') + '\n</full-backup-content>\n';
const extractionRules = '<?xml version="1.0" encoding="utf-8"?>\n<data-extraction-rules>\n  <cloud-backup>\n' + exclusions('    ') + '\n  </cloud-backup>\n  <device-transfer>\n' + exclusions('    ') + '\n  </device-transfer>\n</data-extraction-rules>\n';
function withAndroidPrivateBackup(config) {
  config = withAndroidManifest(config, config => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    app.$['android:allowBackup'] = 'false';
    app.$['android:fullBackupContent'] = '@xml/afroeat_backup_rules';
    app.$['android:dataExtractionRules'] = '@xml/afroeat_data_extraction_rules';
    return config;
  });
  return withDangerousMod(config, ['android', async config => {
    const dir = path.join(config.modRequest.platformProjectRoot, 'app','src','main','res','xml');
    await fs.mkdir(dir,{recursive:true});
    await fs.writeFile(path.join(dir,'afroeat_backup_rules.xml'),legacyRules,'utf8');
    await fs.writeFile(path.join(dir,'afroeat_data_extraction_rules.xml'),extractionRules,'utf8');
    return config;
  }]);
}
module.exports = withAndroidPrivateBackup;
