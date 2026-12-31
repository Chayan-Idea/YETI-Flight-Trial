const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('index.html', 'utf8');
const js = fs.readFileSync('js/yeti-auth.js', 'utf8');
const css = fs.readFileSync('css/yeti-auth.css', 'utf8');
const appCss = fs.readFileSync('css/app.css', 'utf8');
const sw = fs.readFileSync('service-worker.js', 'utf8');
const domainJs = fs.readFileSync('js/yeti-work-domain.js', 'utf8');
const navigationJs = fs.readFileSync('js/main-navigation.js', 'utf8');

assert.match(html, /id="yetiAuthOverlay"/, 'login overlay must be present');
assert.match(html, /<h1>YETI Logistic UAV<\/h1><p>Flight Operations &amp; Engineering Suite<\/p>/, 'application header must show the Flight Operations & Engineering Suite identity');
assert.doesNotMatch(html, /Interactive V&amp;V Document Generator/, 'legacy narrow application descriptor must not remain');
assert.match(html, /class="yeti-auth-kicker">ideaForge YETI Logistic UAV<\/div>/, 'login brand must show ideaForge YETI Logistic UAV');
assert.doesNotMatch(html, /class="yeti-auth-kicker">YETI FLIGHT TRIAL<\/div>/, 'old login brand must not remain');
assert.match(html, /data-yeti-auth-role="admin"/, 'Admin login choice must be present');
assert.match(html, /data-yeti-auth-role="user"/, 'User login choice must be present');
assert.match(html, /id="yetiLogoutBtn"/, 'logout control must be present');
assert.match(html, /yeti-auth\.css\?v=2/, 'auth stylesheet must be versioned and loaded');
assert.match(html, /yeti-auth\.js\?v=3/, 'auth script must be versioned and loaded');
assert.match(js, /adminIds:\s*\['1297',\s*'1636'\]/, 'both Admin IDs must be configured');
assert.match(js, /adminPassword:\s*'12971636'/, 'shared Admin password must be configured');
assert.match(js, /userId:\s*'idea_YETI'/, 'User ID must be configured');
assert.match(js, /userPassword:\s*'000000'/, 'User password must be configured');
assert.match(js, /15\s*\*\s*60\s*\*\s*1000/, '15-minute inactivity interval must be configured');
assert.match(js, /sessionStorage/, 'session must be scoped to the browser tab');
assert.match(js, /hardRefreshKey:\s*'yetiForceLoginAfterHardRefreshV1'/, 'hard refresh must use a one-time tab-scoped marker');
assert.match(js, /event\.ctrlKey\s*&&\s*event\.shiftKey\s*&&\s*\(event\.key === 'R' \|\| event\.key === 'r'\)/, 'Ctrl+Shift+R must mark the tab for re-authentication');
assert.match(js, /if \(hardRefreshRequested\)\s*\{\s*lock\(/, 'a hard-refresh marker must force login on the next page load');
assert.match(js, /visibilitychange/, 'inactive tabs must be checked when visibility changes');
assert.match(js, /pointerdown.*keydown.*click.*scroll.*touchstart.*wheel/s, 'common user activity must reset the inactivity timer');
assert.match(js, /CONFIG\.adminIds\.includes\(enteredId\)/, 'Admin IDs must be checked independently of User credentials');
assert.match(js, /enteredId === CONFIG\.userId/, 'User credentials must be checked separately');
assert.match(js, /role: selectedRole/, 'authenticated role must be retained for future role-specific features');
assert.match(css, /#yetiAuthOverlay\s*\{[\s\S]*position:\s*fixed/, 'fixed login overlay must cover the application until authenticated');
assert.match(sw, /'\.\/js\/yeti-auth\.js'/, 'auth script must be in offline shell');
assert.match(sw, /'\.\/css\/yeti-auth\.css'/, 'auth stylesheet must be in offline shell');
console.log('YETI authentication access-gate checks passed.');

assert.match(html, /id="yetiAuthDomain"/, 'Work Application Domain selector must be present');
assert.match(html, /option value="vv"/, 'V&V domain option must be present');
assert.match(html, /option value="qc"/, 'QC domain option must be present');
assert.match(html, /id="qcDomainWorkspace"/, 'QC must have its own separate workspace');
assert.match(html, /yeti-work-domain\.js\?v=1/, 'domain routing script must be loaded');

assert.match(domainJs, /form\.addEventListener\('submit'/, 'domain selection must be validated before existing authentication');
assert.match(domainJs, /sessionStorage\.setItem\(DOMAIN_KEY,domain\)/, 'selected domain must persist in the existing tab session');
assert.match(domainJs, /yeti:work-domain-changed/, 'domain selection must publish a workspace change event');
assert.match(navigationJs, /activeWorkDomain!=='vv'/, 'V&V module navigation must be blocked outside the V&V domain');
assert.match(navigationJs, /if\(isQc\)[\s\S]*?panel\.hidden=true/, 'QC domain must hide all V&V module panels');
assert.match(navigationJs, /module-tabs/, 'V&V module navigation must be hidden in QC domain');
assert.match(sw, /'\.\/js\/yeti-work-domain\.js'/, 'domain routing script must be cached in the offline shell');
assert.match(sw, /yeti-flight-trial-shell-v\d+/, 'offline shell cache must be versioned for domain routing');

assert.match(html, /app\\.css\\?v=23/, 'main stylesheet must be cache-busted for current application styling');
assert.doesNotMatch(html, /Daily Airworthiness|dailyTabBtn|dailyChecklistTabPanel/, 'removed 01C Daily Airworthiness module must not remain in the webpage');
assert.match(appCss, /\.module-tabs\[hidden\][\s\S]*?display:\s*none\s*!important/, 'hidden V&V module tabs must remain hidden despite grid/flex display rules');
assert.match(appCss, /\.module-nav-heading\[hidden\][\s\S]*?display:\s*none\s*!important/, 'hidden V&V heading must remain hidden');
