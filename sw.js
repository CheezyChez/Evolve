// Offline support for the Evolve fan fork.
// Every file the game needs is saved in the browser the first time you play online.
// Online, the newest files are always used (network first). Offline, the saved copies are used.
const CACHE = 'evolve-fanfork-3.0.20';
const CORE = [
    './',
    'index.html',
    'save-editor.html',
    'save-editor-data.js',
    'save-editor-fork.js',
    'wiki.html',
    'evolved.ico',
    'evolved-light.ico',
    'evolve/main.js',
    'evolve/evolve.css',
    'wiki/wiki.js',
    'wiki/wiki.css',
    'strings/strings.json',
    'lib/lato.css',
    'lib/buefy.min.0.9.22.css',
    'lib/weather-icons.min.css',
    'lib/weather-icons-wind.min.css',
    'lib/lz-string.min.js',
    'lib/cryptojs.min.js',
    'lib/vendor/jquery.min.js',
    'lib/vendor/vue.min.js',
    'lib/vendor/buefy.min.js',
    'lib/vendor/popper.min.js',
    'lib/vendor/Sortable.min.js',
    'lib/vendor/chart.min.js',
    'lib/cat.png',
    'lib/dog.png',
    'font/lato-regular-latin.woff2',
    'font/weathericons-regular-webfont.woff2'
];

self.addEventListener('install', function(e){
    e.waitUntil(caches.open(CACHE).then(function(c){
        // one missing file shouldn't stop the rest from being saved
        return Promise.all(CORE.map(function(u){ return c.add(u).catch(function(){}); }));
    }).then(function(){ return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e){
    e.waitUntil(caches.keys().then(function(keys){
        return Promise.all(keys.filter(function(k){ return k.startsWith('evolve-fanfork-') && k !== CACHE; }).map(function(k){ return caches.delete(k); }));
    }).then(function(){ return self.clients.claim(); }));
});

self.addEventListener('fetch', function(e){
    let req = e.request;
    if (req.method !== 'GET'){ return; }
    let url = new URL(req.url);
    if (url.origin !== self.location.origin){ return; }
    e.respondWith(
        fetch(req).then(function(res){
            if (res && res.ok){
                let copy = res.clone();
                caches.open(CACHE).then(function(c){ c.put(req, copy); });
            }
            return res;
        }).catch(function(){
            return caches.match(req, { ignoreSearch: true }).then(function(hit){
                if (hit){ return hit; }
                if (req.mode === 'navigate'){ return caches.match('index.html').then(function(r){ return r || Response.error(); }); }
                return Response.error();
            });
        })
    );
});
