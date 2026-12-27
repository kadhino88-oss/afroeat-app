# Recette native iOS isolée — candidate non compilée
Le run 51085682457 (commit QA ccfd3e32cacfea18292ae6ca6d0e98f9884afa39) avait compilé et lancé deux fois la version Release non signée, mais a rencontré la boîte système « Open in AfroEat? » avant la vérification du panier. Aucun crash prouvé; le panier et la recherche native restent non validés. Le test proposé est limité à l'ouverture des deux URL publiques, à la confirmation système attendue (titre et deux boutons exacts, une fois par navigation) et à l'observation de l'écran réellement atteint. Toute boîte inconnue reste intacte. Cette recette ne s'exécute pas automatiquement et ne change aucun fichier de production.

## Exécution future uniquement sur Mac/Xcode, après accord
Utiliser un checkout propre du patch cumulatif, un simulateur iPhone vierge dédié à cette recette (jamais un compte ou téléphone réel), Xcode 26.4 ou supérieur comme dans l'ancien workflow, et un environnement isolé de recette. Le test ne requiert ni compte Apple ni publication. Ne pas substituer l'API production à l'API test. Aucune commande commerciale ou paiement.

Avant tout build, exécuter, à la racine:
```bash
node --test scripts/ios/validate-navigation-qa.test.cjs scripts/ios/validate-build-settings.test.cjs
ruby -c scripts/ios/add-qa-target.rb
ruby -c scripts/ios/test-qa-target.rb
```

Sur Mac, dans un checkout jetable **sans répertoire ios/**, configurer SIM_ID (UDID exact du simulateur vierge), puis:
```bash
set -euo pipefail
: "${SIM_ID:?UDID du simulateur iPhone de recette dédié requis}"
test -z "$(git status --porcelain)"
test ! -e ios
export CI=true EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1
export EXPO_PUBLIC_APP_ENV=preview
export EXPO_PUBLIC_API_URL=https://afroeat-api-test.vercel.app/api
export EXPO_PUBLIC_ENABLE_APPLE_PAY=false EXPO_PUBLIC_ENABLE_GOOGLE_PAY=false
curl -fsS --max-time 25 "$EXPO_PUBLIC_API_URL/restaurants/commerce-status" |
  jq -e '.marketplaceCommerceEnabled == false' >/dev/null
xcodebuild -version
xcodebuild -version | awk '/^Xcode / { split($2, v, "."); ok=(v[1]>26 || (v[1]==26 && v[2]>=4)) } END {exit !ok}'
xcrun simctl bootstatus "$SIM_ID" -b
if xcrun simctl get_app_container "$SIM_ID" com.bkentreprise.afroeat app >/dev/null 2>&1; then
  echo 'Refus: AfroEat déjà installé sur ce simulateur' >&2; exit 1
fi
npm ci --legacy-peer-deps --no-audit --no-fund
npx expo prebuild --platform ios --no-install
node -e 'if (require("./ios/Podfile.properties.json")["ios.useFrameworks"] !== "dynamic") process.exit(1)'
(cd ios && pod install --no-ansi)
project="$(find ios -maxdepth 1 -name '*.xcodeproj' -print | head -1)"
workspace="$(find ios -maxdepth 1 -name '*.xcworkspace' -print | head -1)"
test -d "$project" && test -d "$workspace"
ruby scripts/ios/test-qa-target.rb
ruby scripts/ios/add-qa-target.rb "$project" scripts/ios/AfroEatNavigationUITests.swift
settings="$(mktemp)"
xcodebuild -project "$project" -target AfroEatQA -configuration Release \
  -sdk iphonesimulator -showBuildSettings -json \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO >"$settings"
node scripts/ios/validate-build-settings.cjs "$settings"
xcodebuild -list -json -workspace "$workspace" | jq -e '.workspace.schemes | index("AfroEatQA") != null'
result="$(mktemp -d)/results"
mkdir "$result"
xcodebuild -workspace "$workspace" -scheme AfroEatQA -configuration Release \
  -sdk iphonesimulator -destination "id=$SIM_ID" \
  -derivedDataPath "$result/DerivedData" -resultBundlePath "$result/navigation.xcresult" \
  -parallel-testing-enabled NO \
  -only-testing:AfroEatQA/AfroEatNavigationUITests/testColdStartsCartAndExplore \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO test 2>&1 | tee "$result/xcodebuild.log"
```
Le checkout doit contenir les correctifs commités localement ou une copie de travail propre préparée uniquement pour la recette; ne pas pousser un commit pour exécuter cette procédure. Ne supprimer ni réinitialiser aucun simulateur existant.

Vérifier la découverte réelle du test, la compilation et le résultat XCTest (un test exécuté, zéro échec, deux démarrages + les deux destinations vérifiées). Examiner la capture jointe si échec; si iOS expose différemment le titre de l'alerte, ne pas élargir l'autorisation à des alertes inconnues. Adapter la condition à partir de la hiérarchie observée, pas de supposition. Ces contrôles ne valident pas les paiements, une navigation exhaustive, ni les stores.

Documentation officielle: https://developer.apple.com/documentation/xcuiautomation/xcuiapplication/open%28_%3A%29 et https://developer.apple.com/documentation/xctest/handling-ui-interruptions

Le run 52077339062 a échoué à la planification Xcode avant tout XCTest (0 tests) avec le chemin `-Runner.app/PlugIns/.xctest`. Le générateur de cible impose maintenant les noms de produit et de module pour chaque configuration de la cible QA et vérifie les réglages effectivement résolus par Xcode avant la compilation. La fixture Ruby exerce le vrai générateur via la gem xcodeproj ; elle ne remplace pas une compilation native.

## Recette après arrêt du run 52099291709
Le run du 27 décembre a atteint son plafond de durée (105 minutes) alors que les journaux de compilation continuaient à augmenter. La génération et le précontrôle réel des noms de cible ont réussi. Aucune exécution XCTest n'est confirmée. La nouvelle recette CI conserve le runner macos-26-intel standard, Release unsigned, le simulateur privé, l'API test désactivée côté commerce et la vérification stricte d'un unique test. Plafond du job 210 minutes ; build-for-testing plafonné à 155 minutes (watchdog à 145), test-without-building à 20 minutes (watchdog à 15). Même job, même simulateur et manifeste généré par la compilation, sans cache ou transfert d'artefact. Les diagnostics sélectionnés sont bornés et n'incluent pas un dump des variables ; annulations INT/TERM relayées au groupe de processus supervisé. Le watchdog et la propagation de signaux sont testés sur Linux avec des processus de fixture, pas Xcode. La compilation/test restent à vérifier sur Mac.
