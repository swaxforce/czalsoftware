const $ = (s)=>document.querySelector(s), $$ = (s)=>[
        ...document.querySelectorAll(s)
    ];
const paths = {
    user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
    users: 'M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM2 21v-2a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v2M17 4q6 3 0 7m2 4q4 1 3 6',
    menu: 'M3 6h18M3 12h18M3 18h18',
    x: 'M6 6l12 12M6 18 18 6',
    prev: 'm15 6-6 6 6 6',
    next: 'm9 6 6 6-6 6',
    four: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    box: 'm12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
    layers: 'm12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
    gear: 'M9 2h6l.8 3 2 .9 3-.4 2 4-2 2v2l2 2-2 4-3-.5-2 .9L15 22H9l-.8-2.4-2-1-3 .5-2-4 2-2v-2l-2-2 2-4 3 .5 2-.9zM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
    award: 'M6 3h12v5a6 6 0 0 1-12 0zM6 5H2q0 7 5 6M18 5h4q0 7-5 6M12 14v6M7 21h10',
    exit: 'M10 3H3v18h7M9 12h13m-5-5 5 5-5 5',
    code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 3l-4 18',
    chip: 'M4 4h16v16H4zM9 9h6v6H9zM9 1v3m6-3v3M9 20v3m6-3v3M1 9h3m-3 6h3m16-6h3m-3 6h3',
    tasks: 'M10 6h11M10 12h11M10 18h11M2 5l2 2 3-4M2 11l2 2 3-4M2 17l2 2 3-4',
    note: 'M5 3h15v18H5zM3 7h4m-4 5h4m-4 5h4m3-10h6m-6 5h6',
    db: 'M3 6a9 4 0 1 0 18 0 9 4 0 1 0-18 0M3 6v12a9 4 0 0 0 18 0V6M3 12a9 4 0 0 0 18 0',
    door: 'M2 21h20M5 21V4l11-2v19M16 5h3v16M12 12v1',
    plus: 'M12 5v14M5 12h14',
    check: 'm4 12 5 5L20 6',
    clock: 'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0ZM12 6v6l4 2',
    home: 'm3 10 9-8 9 8v11h-6v-7H9v7H3Z'
};
function icon(n) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[n]}"/></svg>`;
}
$$('[data-i]').forEach((el)=>el.outerHTML = icon(el.dataset.i));
$$('.brand').forEach((el)=>el.innerHTML = '<img src="cs-logo.png" alt=""><span>CZAL<small>SOFTWARE</small></span>');

// Ziyaretçi sayfası ve haberler
const nav = {
    anasayfa: 'Ana Sayfa',
    kulup: 'Kulübümüz',
    projeler: 'Projelerimiz',
    ekip: 'Ekibimiz',
    basarilar: 'Başarılarımız',
    haberler: 'Haberler'
};
$('#nav').innerHTML = Object.entries(nav).map(([id, n])=>`<a href="#${id}">${n}</a>`).join('');
function spy() {
    const id = $$('#public section').filter((s)=>s.getBoundingClientRect().top < innerHeight * .37).at(-1)?.id || 'anasayfa';
    $$('#nav a').forEach((a)=>a.classList.toggle('active', a.hash === '#' + id));
}
addEventListener('scroll', spy, {
    passive: true
});
spy();
const slides = [
    [
        'CZAL Robotik',
        'Kulübü',
        'Atölyemizde robotlar tasarlıyor, kod yazıyor ve yarışma pistine birlikte hazırlanıyoruz.',
        'projeler',
        'Projeleri Keşfet',
        'kulup',
        'Kulübümüz'
    ],
    [
        'Robot Kol',
        'Atölyesi',
        'Bir nesneyi kavramak için kaç motor gerekir? Robot kolumuzun tasarım ve test aşamalarını keşfedin.',
        'projeler',
        'Projelerimiz',
        'ekip',
        'Ekibimiz'
    ],
    [
        'Atölyede',
        'Birlikte',
        'İlk devreden test sürüşüne uzanan süreçte yazılım, elektronik ve mekanik ekiplerimizi tanıyın.',
        'ekip',
        'Ekibimiz',
        'haberler',
        'Haberler'
    ]
];
let slide = 0;
function change(n) {
    slide = (n + slides.length) % slides.length;
    let [a, b, c, d, e, f, g] = slides[slide];
    $('#intro').innerHTML = `<div class="arrive"><div class="kicker">Fatsa Cahit Zarifoğlu Anadolu Lisesi</div><h1>${a}<br><span class="highlight">${b}</span></h1><p>${c}</p><div class="row"><a class="btn primary" href="#${d}">${icon(d === 'ekip' ? 'users' : 'layers')}${e}</a><a class="btn outline" href="#${f}">${icon(f === 'haberler' ? 'note' : 'users')}${g}</a></div></div>`;
    $$('.photos img').forEach((img, i)=>img.classList.toggle('on', i === slide));
    $('#pips').innerHTML = slides.map((s, i)=>`<button data-slide="${i}" aria-label="${s[0]} ${s[1]}" class="${i === slide ? 'active' : ''}" aria-pressed="${i === slide}"></button>`).join('');
}
change(0);
let swipe;
$('.hero').addEventListener('touchstart', (e)=>swipe = e.touches[0].clientX, {
    passive: true
});
$('.hero').addEventListener('touchend', (e)=>{
    let dx = e.changedTouches[0].clientX - swipe;
    if (Math.abs(dx) > 70) change(slide - Math.sign(dx));
});
const news = [
    [
        'team',
        'Atölye',
        '12 Aralık 2026',
        'Robotumuz ilk pist testine çıktı',
        'İlk turda robotun virajlarda neden çizgiden uzaklaştığını araştırdık. Sensörlerin yerden yüksekliğini değiştirdik ve motor hızlarını yeniden ayarladık. Her denemede aynı virajı kayda alarak sonuçları karşılaştırdık.'
    ],
    [
        'circuit',
        'Eğitim',
        '5 Aralık 2026',
        'Arduino ile ilk devremizi kurduk',
        'Atölyeye yeni katılan arkadaşlarımızla bir LED devresi kurduk. Ardından kodda bekleme süresini değiştirip ışığın yanıp sönme hızını gözlemledik. Bir sonraki çalışmamızda devreye mesafe sensörü ekleyeceğiz.'
    ],
    [
        'cup',
        'Yarışma',
        '28 Kasım 2026',
        'MEB Robot Yarışması için hazırlıklar başladı',
        'Yarışma ekibimiz çalışma takvimini hazırladı. Mekanik ekibi gövdeyi hafifletmek, yazılım ekibi ise sensörleri farklı ışık koşullarında denemek için çalışıyor.'
    ],
    [
        'arm',
        'Proje',
        '21 Kasım 2026',
        'Robot kol atölyesinde ilk prototip',
        'Nesneleri farklı yüksekliklerden alabilmek için robot kolun eklem açılarını değiştirdik. Kavrayıcı uç için iki farklı tasarım denedik.'
    ],
    [
        'rover',
        'Atölye',
        '14 Kasım 2026',
        'Mesafe sensörünü test ettik',
        'Robot ile engel arasındaki uzaklığı cetvelle ölçtük. Ölçümleri sensörün verdiği sonuçlarla karşılaştırarak hata payını inceledik.'
    ]
];
const works = [
    [
        'rover',
        'Mobil robot',
        'Mekanik ve yazılım',
        'Otonom keşif aracı',
        'Dört tekerlekli araç, önündeki engellerin uzaklığını ultrasonik sensörle ölçüyor. Kontrol kartı bu ölçümlere göre motor hızını ve dönüş yönünü belirliyor.'
    ],
    [
        'arm',
        'Otomasyon',
        'Mekanik ve elektronik',
        'Robot kol',
        'Servo motorlarla hareket eden kolun görevi, nesneleri kavrayıp farklı bir noktaya taşımak. Ekip, kavrama kuvvetini ve kolun uzanabileceği alanı test ediyor.'
    ],
    [
        'circuit',
        'Akıllı sistemler',
        'Matematik ve yazılım',
        'Fonksiyonlu kapı',
        'Matematik ile elektroniği buluşturan kapı projesinde bir fonksiyonun girdisiyle çıktısı arasındaki ilişkiyi fiziksel bir düzenekle görünür hâle getiriyoruz.'
    ]
];
const groups = [
    [
        'code',
        'Yazılım',
        'Hareket algoritmalarını yazıyor, sensör verilerini işliyor ve kulüp uygulamalarını geliştiriyoruz.'
    ],
    [
        'chip',
        'Elektronik',
        'Kontrol kartlarını, motor sürücülerini ve sensörleri devreye alıp test ediyoruz.'
    ],
    [
        'gear',
        'Mekanik',
        'Gövde parçalarını çiziyor, prototipleri üretiyor ve montajı tamamlıyoruz.'
    ]
];
function stories(data, type) {
    return data.map(([img, tag, date, title], i)=>`<button class="story" data-story="${type}${i}"><div class="photo"><img alt="" src="${img}.webp"></div><div class="meta"><strong>${tag}</strong><b>·</b>${date}</div><h3>${title}</h3></button>`).join('');
}
function archive(expand) {
    $('#stories').innerHTML = stories(expand ? news : news.slice(0, 3), 'n');
    $('.more').innerHTML = (expand ? 'Daha az göster' : 'Tüm haberler') + icon('four');
    $('.more').setAttribute('aria-expanded', expand);
}
archive(false);
$('#works').innerHTML = stories(works, 'p');
$('#teams').innerHTML = groups.map(([i, t, p])=>`<article class="teamBox">${icon(i)}<h3>${t}</h3><p>${p}</p></article>`).join('');
const modal = $('#modal');
function show(tag, title, body, img) {
    $('#dialogBody').innerHTML = (img ? `<img src="${img}.webp" class="cover" alt="">` : '') + `<div class="copy"><div class="kicker">${tag}</div><h2>${title}</h2>${body}</div>`;
    modal.showModal();
    modal.scrollTop = 0;
}
modal.onclick = (e)=>{
    if (e.target === modal) modal.close();
};
const inside = $('#inside'), pub = $('#public'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
let busy = false, motion = !reduced.matches;

// Bu geçiş örnek paneli açar. Gerçek uygulamada yalnızca oturum doğrulandıktan sonra çağırın.
function login(button) {
    if (busy) return;
    busy = true;
    closeMenu();
    const canvas = $('#warp');
    const ctx = canvas.getContext('2d');
    const root = document.body;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    const rect = button.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const w = document.documentElement.clientWidth, h = innerHeight;
    const scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(3200000 / (w * h)));
    const clamp = v => Math.min(1, Math.max(0, v));
    const random = Math.random;
    let start, ended = false;

    function finish() {
        if (ended) return;
        ended = true;
        canvas.hidden = true;
        canvas.width = canvas.height = 1;
        pub.hidden = true;
        inside.hidden = false;
        inside.style.clipPath = '';
        inside.inert = pub.inert = false;
        root.classList.remove('switching', 'burst');
        if (page !== 'home' || !$('#page').innerHTML) go('home');
        window.scrollTo({top: 0, behavior: 'instant'});
        busy = false;
        $('#page').setAttribute('tabindex', '-1');
        $('#page').focus({preventScroll:true});
    }
    if (!motion || !ctx || !w || !h) return finish();
    root.classList.add('switching');
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    ctx.scale(scale, scale);
    canvas.hidden = false;
    pub.inert = inside.inert = true;
    inside.style.clipPath = 'inset(0 0 100% 0)';
    inside.hidden = false;
    go('home');

    // Parçalar, düğmenin sayfadaki gerçek konumundan ve boyutundan üretilir.
    const shards = Array.from({length: 112}, (_, i) => {
        const dx = (random() - .5) * rect.width;
        const dy = (random() - .5) * rect.height;
        const angle = Math.atan2(dy * 2, dx) + (random() - .5) * 1.25;
        const speed = (60 + random() * 310) * Math.min(1, w / 590 + .28);
        return {dx, dy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
            size: 4 + random() * 12, spin: random() * 11 - 5, digit: i % 3 === 0,
            color: [accent, '#ffccc4', '#fff', '#72cfdf', accent][i % 5]};
    });
    function burst(age) {
        if (age < 0 || age >= 1) return;
        const p = 1 - (1 - age) ** 3;
        ctx.save();
        ctx.globalAlpha = (1 - age) ** 2;
        ctx.lineWidth = 3 * (1 - age);
        ctx.strokeStyle = '#fff';
        ctx.beginPath();
        ctx.arc(cx, cy, 9 + 128 * p, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = 'bold 17px monospace';
        for (const s of shards) {
            ctx.save();
            ctx.translate(cx + s.dx + p * s.vx, cy + s.dy + p * s.vy + age * age * 118);
            ctx.rotate(s.spin * p);
            ctx.globalAlpha = clamp(1.5 - age * 1.6);
            ctx.fillStyle = s.color;
            if (s.digit) ctx.fillText(s.dx > 0 ? '1' : '0', 0, 0);
            else {
                const size = s.size * (1 - age);
                ctx.beginPath();
                ctx.moveTo(-size, -size / 2);
                ctx.lineTo(size, 0);
                ctx.lineTo(-size / 3, size);
                ctx.fill();
            }
            ctx.restore();
        }
        ctx.restore();
    }

    // Düzensiz yırtık çizgisi ve rakamlar aynı sınırı izler. Her karede yeni gürültü üretmeyin.
    const columns = Math.min(170, Math.ceil(w / 9));
    const stride = w / columns, slope = .67 * h / w;
    const teeth = Array.from({length: columns + 1}, (_, i) =>
        15 * Math.sin(i * .44) + 10 * Math.sin(i * .21) + 36 * (random() - .5));
    const cells = Array.from({length: columns + 1}, () =>
        Array.from({length: 16}, () => random()));
    const step = w < 600 ? 14 : 17;
    const band = step * 8;
    function tear(progress, elapsed) {
        const head = -band - 50 + (h + slope * w + 2 * band + 100) * progress;
        const edge = teeth.map((n, i) => head - slope * (w - i * stride) + n
            + 12 * Math.sin(i * .25 + progress * 12));
        const points = edge.map((y, i) => Math.round(i * stride) + 'px ' + Math.round(y) + 'px');
        inside.style.clipPath = 'polygon(0 0,' + points.join(',') + ',100% 0)';
        ctx.save();
        ctx.beginPath();
        edge.forEach((y, i) => ctx.lineTo(i * stride, y));
        ctx.shadowColor = '#7ad7e5';
        ctx.shadowBlur = 13;
        ctx.strokeStyle = '#ecfcff';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
        ctx.font = 'bold ' + (step - 1) + 'px monospace';
        ctx.textAlign = 'center';
        for (let i = 0; i < columns; i++) {
            const x = i * stride;
            const y = (edge[i] + edge[i + 1]) / 2;
            if (y < -band - 20 || y > h + band + 20) continue;
            const first = Math.floor(y / step) - 8;
            for (let j = 0; j < 16; j++) {
                const row = first + j;
                const seed = cells[i][(row + 1600) % 16];
                const dy = row * step - y;
                const density = clamp(1 - Math.abs(dy) / band);
                if (density < seed * .85) continue;
                const drift = dy < 0 ? (1 - density) ** 2 * (seed - .7) * 115 : 0;
                ctx.globalAlpha = density * .96;
                ctx.fillStyle = dy > 0 ? '#032737' : '#041a23';
                ctx.fillRect(x + drift, row * step, stride + 1, step + 1);
                ctx.fillStyle = seed > .71 ? accent : seed > .35 ? '#ebfbff' : '#7ce0ee';
                ctx.fillText((i + row + Math.floor(elapsed / 86 + seed * 7)) % 2 ? '1' : '0',
                    x + drift + stride / 2, row * step + step - 3);
            }
        }
        ctx.globalAlpha = 1;
    }

    function frame(now) {
        start ??= now;
        const ms = Math.max(0, now - start);
        if (ms >= 1850 || Math.abs(innerHeight - h) > 120 ||
            Math.abs(document.documentElement.clientWidth - w) > 30) return finish();
        ctx.clearRect(0, 0, w, h);
        if (ms >= 130) root.classList.add('burst');
        if (ms >= 220) {
            const t = clamp((ms - 220) / 1630);
            tear(t * .68 + .32 * t * t * (3 - 2 * t), ms);
        }
        burst((ms - 130) / 770);
        requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
}

// Üye menüsü ve bellekte tutulan örnek veriler. Okul sistemleri için yalnızca bilgi ekranı var.
const pages = {
    home: [
        'four',
        'Genel Bakış'
    ],
    arena: [
        'code',
        'Kod Arena'
    ],
    inventory: [
        'box',
        'Kulüp Envanteri'
    ],
    tasks: [
        'tasks',
        'Görevlerim'
    ],
    notes: [
        'note',
        'CZAL Defter'
    ],
    db: [
        'db',
        'Okul Veri Tabanı'
    ],
    stock: [
        'layers',
        'Malzeme Stok'
    ],
    door: [
        'door',
        'Fonksiyonlu Kapı'
    ],
    settings: [
        'gear',
        'Ayarlar'
    ]
};
const plans = {
    db: [
        'Okul veri tabanı',
        'Okulun izin verdiği kayıtları burada görüntüleyebileceksiniz. Bu önizlemede öğrenci veya personel verisi bulunmuyor.'
    ],
    stock: [
        'Malzeme stok sistemi',
        'Okulun stok uygulaması bağlandığında malzeme listesi, giriş ve çıkış hareketleri bu bölümden takip edilebilecek.'
    ],
    door: [
        'Fonksiyonlu kapı',
        'Kapı uygulaması bağlandığında cihaz bilgileri ve izin verilen işlemler burada yer alacak. Bu ekran fiziksel kapıya komut göndermez.'
    ]
};
let page = 'home', note = '', tasks = [
    [
        'Mesafe sensörünü test et',
        false
    ],
    [
        'Robot kolun çizimini tamamla',
        false
    ],
    [
        'Motor bağlantılarını kontrol et',
        true
    ]
];
const items = [
    [
        'Arduino Uno R3',
        'Kontrol kartı',
        'A-01',
        6
    ],
    [
        'HC-SR04',
        'Mesafe sensörü',
        'B-02',
        4
    ],
    [
        'SG90',
        'Servo motor',
        'C-03',
        12
    ],
    [
        'L298N',
        'Motor sürücü',
        'A-04',
        0
    ],
    [
        'ESP32',
        'Kontrol kartı',
        'A-02',
        3
    ]
];
const challenges = [
    [
        'Python',
        'Bu kod ekrana hangi sayıyı yazar?',
        'hiz = 4\nfor i in range(3):\n    hiz += 2\nprint(hiz)',
        [
            '6',
            '8',
            '10'
        ],
        2,
        'Döngü üç kez çalışır. Her adımda hız 2 artar.'
    ],
    [
        'Arduino',
        'LED ne kadar süre yanar?',
        'digitalWrite(13, HIGH);\ndelay(750);\ndigitalWrite(13, LOW);',
        [
            '0,75 saniye',
            '7,5 saniye',
            '75 saniye'
        ],
        0,
        'delay süresi milisaniye cinsindendir. 750 milisaniye 0,75 saniyedir.'
    ],
    [
        'JavaScript',
        'Robot hangi komutu alır?',
        `const mesafe = 15;
const komut = mesafe < 20 ? "dur" : "ilerle";
console.log(komut);`,
        [
            'ilerle',
            'dur',
            'sağa dön'
        ],
        1,
        '15, 20’den küçük olduğu için ilk seçenek çalışır.'
    ]
];
let q = 0, solved = new Set(), search = '';
const escapeHTML = (value)=>value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
function closeMenu() {
    inside.classList.remove('open');
    $('#nav').classList.remove('visible');
    $('header .mobile').setAttribute('aria-expanded', 'false');
}
function drawNav() {
    $('#links').innerHTML = Object.entries(pages).map(([key, [i, t]])=>(key === 'home' ? '<div class="label">Kulüp</div>' : key === 'db' ? '<div class="label">Okul sistemleri</div>' : key === 'settings' ? '<div class="label">Hesap</div>' : '') + `<button class="side ${key === page ? 'selected' : ''}" data-page="${key}" ${key === page ? 'aria-current="page"' : ''}>${icon(i)}${t}${plans[key] ? '<span class="spacer"></span>' + icon('clock') : ''}</button>`).join('');
}
function tasklist() {
    return tasks.map(([task, done], i)=>`<label class="task"><input type="checkbox" data-task="${i}" ${done ? 'checked' : ''}><span>${escapeHTML(task)}</span></label>`).join('');
}
function inventoryRows() {
    const term = search.toLocaleLowerCase('tr').trim();
    return items.map(([name, type, loc, n, held], i)=>[
            name,
            type,
            loc
        ].join(' ').toLocaleLowerCase('tr').includes(term) ? `<div class="stockrow"><div><strong>${name}</strong><small>${type} · Raf ${loc}</small></div><span>${n} adet</span><button data-item="${i}" class="btn ${held ? 'primary' : 'outline'}" ${!n && !held ? 'disabled' : ''}>${held ? 'İade et' : !n ? 'Tükendi' : 'Ödünç al'}</button></div>` : '').join('') || '<p>Aramanızla eşleşen malzeme yok.</p>';
}
function quiz() {
    const [lang, title, code, answers] = challenges[q];
    return `<div class="row tabs">${challenges.map(([name], i)=>`<button class="option ${i === q ? 'chosen' : ''}" data-lang="${i}">${name}${solved.has(i) ? icon('check') : ''}</button>`).join('')}</div><h3>${title}</h3><pre><code>${escapeHTML(code)}</code></pre><div class="row answers">${answers.map((a, i)=>`<button class="option" data-answer="${i}">${a}</button>`).join('')}</div><p role="status" id="feedback"></p>`;
}

// Panel bölümleri. Kod Arena tam sürüm bağlantısı ayrı bir sekme açar.
function go(key) {
    if (inside.hidden || !pages[key]) return;
    page = key;
    closeMenu();
    drawNav();
    $('#crumb').textContent = pages[key][1];
    document.title = pages[key][1] + ' · CZAL Software';
    const done = tasks.filter((t)=>t[1]).length, held = items.filter((t)=>t[4]).length;
    let body = '';
    if (key === 'home') body = `<div class="kicker highlight">CZAL ROBOTİK KULÜBÜ</div><h2>Hoş geldin!</h2><div class="dashgrid">${[
        [
            'arena',
            'Kod Arena',
            solved.size + ' / 3 alıştırma'
        ],
        [
            'inventory',
            'Kulüp Envanteri',
            held ? held + ' malzeme ödünç aldın' : 'Ödünç alınan malzeme yok'
        ],
        [
            'tasks',
            'Görevlerim',
            done + ' / ' + tasks.length + ' tamamlandı'
        ]
    ].map(([id, t, d])=>`<button class="panel quick" data-page="${id}">${icon(pages[id][0])}<h3>${t}</h3><p>${d}</p></button>`).join('')}</div><div class="split"><div class="panel banner"><div class="kicker highlight">Kod Arena</div><h2>Robotunu<br>kodla.</h2><button class="btn primary" data-page="arena">${icon('code')}Alıştırmayı aç</button></div><div class="panel"><div class="flex"><h3>Görevlerim</h3><button data-page="tasks" class="highlight">Tümü</button></div>${tasklist()}</div></div><h3>Okul sistemleri</h3><div class="dashgrid">${Object.keys(plans).map((id)=>`<button class="panel system" data-page="${id}">${icon(pages[id][0])}<div>${pages[id][1]}<small>Bağlantı bekleniyor</small></div></button>`).join('')}</div>`;
    else if (key === 'arena') body = `<div class="kicker highlight">Kodlama atölyesi</div><h2>Kod Arena</h2><div class="split arena"><div class="panel" id="exercise">${quiz()}</div><div><div class="panel"><h3>Alıştırmalarım</h3><p id="score">${solved.size} / 3 tamamlandı</p><progress max="3" value="${solved.size}"></progress></div><div class="panel"><h3>Tam sürüm</h3><p>Akademi, Arduino stüdyosu ve çok oyunculu yarışmalar için Kod Arena’yı yeni sekmede açın. Ayrı oturum gerekebilir.</p><a class="btn primary" href="https://kodarena-wk2j.onrender.com" target="_blank" rel="noopener noreferrer">Kod Arena’yı aç</a></div></div></div>`;
    else if (key === 'inventory') body = `<h2>Kulüp Envanteri</h2><div class="panel"><input class="field" id="search" type="search" placeholder="Malzeme veya raf ara" aria-label="Malzeme veya raf ara" value="${escapeHTML(search)}"><div id="stockrows">${inventoryRows()}</div><p>Örnek stoklar ve ödünç işlemleri yalnızca bu demoda geçerlidir.</p></div>`;
    else if (key === 'tasks') body = `<h2>Görevlerim</h2><div class="panel"><form id="taskForm" class="row"><input id="newTask" class="field" placeholder="Yeni görev" aria-label="Yeni görev" maxlength="90" required><button class="btn primary">Ekle</button></form>${tasklist()}</div>`;
    else if (key === 'notes') body = `<h2>CZAL Defter</h2><div class="panel"><textarea id="note" class="field" aria-label="Atölye notları" placeholder="Atölye notlarını buraya yazabilirsin…" rows="10">${escapeHTML(note)}</textarea><p>Notlar bu demo oturumu boyunca saklanır.</p></div>`;
    else if (key === 'settings') body = `<h2>Ayarlar</h2><div class="panel"><h3>Vurgu rengi</h3><div class="row tabs">${[
        '#f39289',
        '#81cfe1',
        '#c3cbd4',
        '#e7b5b7'
    ].map((c, i)=>`<button class="color" data-color="${c}" aria-label="${[
            'Mercan',
            'Açık petrol mavisi',
            'Çelik grisi',
            'Gül kurusu'
        ][i]}" style="background:${c}">${getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() === c ? icon('check') : ''}</button>`).join('')}</div><label class="task"><input id="motion" type="checkbox" ${motion ? 'checked' : ''}>Giriş animasyonu</label><button class="btn primary" data-act="replay">Geçişi tekrar oynat</button></div>`;
    else body = `<div class="kicker highlight">Okul sistemleri</div><h2>${plans[key][0]}</h2><div class="panel pending">${icon(pages[key][0])}<h3>Bağlantı bekleniyor</h3><p>${plans[key][1]}</p><button class="btn outline" data-page="home">Panele dön</button></div>`;
    $('#page').innerHTML = `<div class="arrive">${body}</div>`;
    if (!busy) window.scrollTo({
        top: 0,
        behavior: 'instant'
    });
}

// Çıkışta örnek ilerlemeyi, stokları ve notları sıfırla.
function logout() {
    closeMenu();
    inside.hidden = true;
    pub.hidden = false;
    note = '';
    search = '';
    q = 0;
    solved.clear();
    items.forEach((item)=>{
        if (item[4]) item[3]++;
        item[4] = false;
    });
    tasks.length = 3;
    tasks.forEach((t, i)=>t[1] = i === 2);
    document.title = 'CZAL Robotik Kulübü';
    if (location.protocol !== 'file:') history.replaceState(null, '', location.pathname + location.search);
    if (!busy) window.scrollTo({
        top: 0,
        behavior: 'instant'
    });
    spy();
}
document.addEventListener('click', (e)=>{
    const b = e.target.closest('a,button');
    if (!b || busy) return;
    const d = b.dataset;
    if (b.closest('header')) closeNavUnlessToggle(b);
    if (d.slide != null) change(+d.slide);
    if (d.page) go(d.page);
    if (d.story) {
        let [img, tag, date, title, desc] = (d.story[0] === 'n' ? news : works)[+d.story.slice(1)];
        show(tag + ' · ' + date, title, `<p>${desc}</p><small>Önizleme için hazırlanan temsilî içerik.</small>`, img);
    }
    if (d.item != null) {
        let a = items[+d.item];
        if (!a[4] && !a[3]) return;
        a[3] += a[4] ? 1 : -1;
        a[4] = !a[4];
        $('#stockrows').innerHTML = inventoryRows();
    }
    if (d.lang != null) {
        q = +d.lang;
        $('#exercise').innerHTML = quiz();
    }
    if (d.answer != null) {
        let ok = +d.answer === challenges[q][4];
        $$('[data-answer]').forEach((el)=>el.classList.remove('right', 'wrong'));
        b.classList.add(ok ? 'right' : 'wrong');
        $('#feedback').textContent = ok ? 'Doğru! ' + challenges[q][5] : 'Henüz olmadı. Bir daha dene.';
        if (ok) {
            solved.add(q);
            $('progress').value = solved.size;
            $('#score').textContent = solved.size + ' / 3 tamamlandı';
            $$('[data-lang]')[q].innerHTML = challenges[q][0] + icon('check');
        }
    }
    if (d.color) {
        document.documentElement.style.setProperty('--accent', d.color);
        go('settings');
    }
    switch(d.act){
        case 'exit':
            logout();
            break;
        case 'login':
            login(b);
            break;
        case 'replay':
            motion = true;
            $('#motion').checked = true;
            inside.hidden = true;
            pub.hidden = false;
            window.scrollTo({top:0,behavior:'instant'});
            login($('.login'));
            break;
        case 'menu':
            if (inside.hidden) {
                const on = $('#nav').classList.toggle('visible');
                b.setAttribute('aria-expanded', on);
            } else inside.classList.toggle('open');
            break;
        case 'next':
            change(slide + 1);
            break;
        case 'prev':
            change(slide - 1);
            break;
        case 'close':
            modal.close();
            break;
        case 'team':
            location.hash = 'ekip';
            break;
        case 'archive':
            archive(b.getAttribute('aria-expanded') !== 'true');
            break;
        case 'wins':
            show('Başarı arşivi', 'Atölyeden piste', '<h3>İlk otonom sürüş</h3><p>Robotun sensör verilerine göre hızını ayarlayarak parkuru tamamlaması ilk hedefimizdi. Test günlüğünde her tur için süreyi ve çizgiden çıkılan noktaları kaydettik.</p><h3>Robot kol prototipi</h3><p>Farklı boyuttaki parçaları kavrayabilen bir uç tasarladık ve denemeleri tamamladık.</p><small>Örnek arşiv · Resmî yarışma sonuçları henüz eklenmedi.</small>', 'cup');
            break;
    }
});
function closeNavUnlessToggle(b) {
    if (b.dataset.act !== 'menu') closeMenu();
}
document.addEventListener('keydown', (e)=>{
    if (e.key === 'Escape') closeMenu();
});
document.addEventListener('input', (e)=>{
    if (e.target.id === 'search') {
        search = e.target.value;
        $('#stockrows').innerHTML = inventoryRows();
    }
    if (e.target.id === 'note') note = e.target.value;
});
document.addEventListener('change', (e)=>{
    let el = e.target;
    if (el.dataset.task != null) {
        tasks[+el.dataset.task][1] = el.checked;
        if (page === 'home') $$('.quick p')[2].textContent = tasks.filter((t)=>t[1]).length + ' / ' + tasks.length + ' tamamlandı';
    }
    if (el.id === 'motion') motion = el.checked;
});
document.addEventListener('submit', (e)=>{
    e.preventDefault();
    if (e.target.id === 'taskForm') {
        let value = $('#newTask').value.trim();
        if (value) {
            tasks.push([
                value,
                false
            ]);
            go('tasks');
        }
    }
});
