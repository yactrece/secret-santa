const socket = io();
const STORAGE_KEY = 'secretSanta';

let isAdmin = false;
let myName = null;
let names = [];   // partecipanti registrati
let pairs = [];   // coppie vietate (solo admin)

// Elementi DOM
const nameScreen = document.getElementById('nameScreen');
const mainScreen = document.getElementById('mainScreen');
const resultScreen = document.getElementById('resultScreen');
const nameInput = document.getElementById('nameInput');
const connectBtn = document.getElementById('connectBtn');
const budgetInput = document.getElementById('budgetInput');
const pairA = document.getElementById('pairA');
const pairB = document.getElementById('pairB');
const addPairBtn = document.getElementById('addPairBtn');
const pairsList = document.getElementById('pairsList');
const pairsWarning = document.getElementById('pairsWarning');
const errorMessage = document.getElementById('errorMessage');
const participantsList = document.getElementById('participantsList');
const adminPanel = document.getElementById('adminPanel');
const waitingPanel = document.getElementById('waitingPanel');
const startBtn = document.getElementById('startBtn');
const leaveBtn = document.getElementById('leaveBtn');
const resetBtn = document.getElementById('resetBtn');
const resultCard = document.querySelector('.result-card');
const assignedName = document.getElementById('assignedName');
const saveBtn = document.getElementById('saveBtn');
const savePreview = document.getElementById('savePreview');

// Nome + token salvati: permettono di rientrare dopo blocco schermo o ricarica
function loadSaved() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
}
function save(data) {
    try {
        if (data) localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        else localStorage.removeItem(STORAGE_KEY);
    } catch {}
}

// Inserimento nome
connectBtn.addEventListener('click', () => {
    const name = nameInput.value.trim();
    if (!name) {
        showError('Inserisci un nome!');
        return;
    }
    socket.emit('registerName', { name });
});

nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') connectBtn.click();
});

// Impostazioni admin: ogni modifica va al server, che rimanda lo stato valido
function sendSettings(newPairs) {
    socket.emit('updateSettings', { budget: Number(budgetInput.value), pairs: newPairs });
}

budgetInput.addEventListener('change', () => sendSettings(pairs));

addPairBtn.addEventListener('click', () => {
    const a = pairA.value, b = pairB.value;
    if (!a || !b || a === b) {
        showError('Scegli due persone diverse!');
        return;
    }
    sendSettings([...pairs, [a, b]]);
});

pairsList.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-index]');
    if (!btn) return;
    sendSettings(pairs.filter((_, i) => i !== Number(btn.dataset.index)));
});

startBtn.addEventListener('click', () => {
    socket.emit('startAssignment');
    startBtn.disabled = true;
    startBtn.textContent = '⏳ Elaborazione...';
});

leaveBtn.addEventListener('click', () => {
    socket.emit('leave');
    save(null);
    myName = null;
    isAdmin = false;
    showScreen('name');
});

resetBtn.addEventListener('click', () => {
    if (confirm('Ricominciare da capo? Tutti tornano alla scelta del nome e l\'estrazione va rifatta.')) {
        socket.emit('reset');
    }
});

// Eventi Socket.IO
socket.on('connect', () => {
    const saved = loadSaved();
    if (saved) socket.emit('registerName', saved);
});

socket.on('isAdmin', (admin) => {
    isAdmin = admin;
    updateAdminPanel();
});

socket.on('registered', (data) => {
    myName = data.name;
    save(data);
    errorMessage.textContent = '';
    if (resultScreen.classList.contains('hidden')) showScreen('main');
});

socket.on('error', (message) => {
    // Rientro fallito (es. server riavviato e nome preso da altri): si riparte
    if (!myName && loadSaved()) save(null);
    showError(message);
    startBtn.disabled = false;
    startBtn.textContent = '🎁 Avvia Assegnazione';
});

socket.on('roster', (roster) => {
    names = roster.map(p => p.name);
    renderParticipants(roster);
    renderPairPicker();
});

socket.on('budget', (budget) => {
    document.querySelectorAll('.budget-value').forEach(el => { el.textContent = budget + '€'; });
    if (document.activeElement !== budgetInput) budgetInput.value = budget;
});

socket.on('settings', (settings) => {
    pairs = settings.pairs;
    if (document.activeElement !== budgetInput) budgetInput.value = settings.budget;
    renderPairs();
    renderWarning(settings.check);
});

socket.on('reset', (adminName) => {
    resultCard.classList.remove('opened', 'revealed');
    assignedName.textContent = '';
    startBtn.disabled = false;
    startBtn.textContent = '🎁 Avvia Assegnazione';
    if (myName === adminName) {
        showScreen('main');
    } else {
        save(null);
        myName = null;
        isAdmin = false;
        showScreen('name');
    }
});

socket.on('secretSanta', (name) => {
    if (!resultScreen.classList.contains('hidden')) return; // già mostrato
    assignedName.textContent = name;
    showScreen('result');
});

// Funzioni di utilità
let errorTimer;
function showError(message) {
    errorMessage.textContent = message;
    clearTimeout(errorTimer);
    errorTimer = setTimeout(() => { errorMessage.textContent = ''; }, 5000);
}

// Condivide il link della stanza: su iPhone/Mac il menu include AirDrop
document.getElementById('inviteBtn').addEventListener('click', async () => {
    const url = location.origin;
    if (navigator.share) {
        try { await navigator.share({ title: 'Secret Santa 🎄', text: 'Entra nel Secret Santa!', url }); return; }
        catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); showError('Link copiato: ' + url); }
    catch { showError('Manda questo link: ' + url); }
});

// Salva il risultato come immagine (disegnata su canvas, niente librerie)
saveBtn.addEventListener('click', async () => {
    await document.fonts.ready;
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1350;
    const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, c.height);
    bg.addColorStop(0, '#12203a'); bg.addColorStop(1, '#0b1424');
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(255,255,255,0.7)';
    for (let i = 0; i < 120; i++) {
        g.beginPath();
        g.arc(Math.random() * c.width, Math.random() * c.height, Math.random() * 3 + 1, 0, 7);
        g.fill();
    }
    const box = g.createLinearGradient(140, 520, 940, 860);
    box.addColorStop(0, '#d7263d'); box.addColorStop(1, '#9e1b2c');
    g.fillStyle = box;
    g.beginPath(); g.roundRect(120, 500, 840, 340, 40); g.fill();
    g.textAlign = 'center';
    g.fillStyle = '#f4c95d';
    g.font = '600 44px Inter, sans-serif';
    g.fillText('✦ SECRET SANTA ✦', 540, 260);
    g.fillStyle = '#f6f3ee';
    g.font = 'italic 600 64px Fraunces, Georgia, serif';
    g.fillText('Il tuo Secret Santa è...', 540, 420);
    let size = 140;
    do { g.font = `800 ${size}px Fraunces, Georgia, serif`; size -= 6; }
    while (g.measureText(assignedName.textContent).width > 760 && size > 40);
    g.fillStyle = '#ffe7a8';
    g.textBaseline = 'middle';
    g.fillText(assignedName.textContent, 540, 675);
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#f6f3ee';
    g.font = '500 48px Inter, sans-serif';
    g.fillText(`🎁 budget massimo ${document.querySelector('.budget-value').textContent}`, 540, 1000);
    g.fillStyle = 'rgba(246,243,238,0.6)';
    g.font = '500 38px Inter, sans-serif';
    g.fillText(myName ? `Per ${myName} · non dirlo a nessuno 🤫` : 'Non dirlo a nessuno 🤫', 540, 1100);

    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const file = new File([blob], 'secret-santa.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; }
        catch (e) { if (e.name === 'AbortError') return; }
    }
    // Niente condivisione (es. http): mostra l'immagine, su iPhone tieni premuto -> Salva in Foto
    URL.revokeObjectURL(savePreview.querySelector('img').src);
    savePreview.querySelector('img').src = URL.createObjectURL(blob);
    savePreview.classList.remove('hidden');
});

savePreview.addEventListener('click', (e) => {
    if (e.target.tagName !== 'IMG') savePreview.classList.add('hidden');
});

function showScreen(screen) {
    nameScreen.classList.toggle('hidden', screen !== 'name');
    mainScreen.classList.toggle('hidden', screen !== 'main');
    resultScreen.classList.toggle('hidden', screen !== 'result');
    if (screen === 'main') updateAdminPanel();
    updateResetBtn();
}

function updateResetBtn() {
    resetBtn.classList.toggle('hidden', !isAdmin || !nameScreen.classList.contains('hidden'));
}

function renderPairPicker() {
    for (const select of [pairA, pairB]) {
        const prev = select.value;
        select.replaceChildren(...names.map(n => {
            const opt = document.createElement('option');
            opt.value = n;
            opt.textContent = n;
            return opt;
        }));
        if (names.includes(prev)) select.value = prev;
    }
    if (pairA.value === pairB.value && names.length > 1) pairB.value = names.find(n => n !== pairA.value);
}

const WARNINGS = {
    reciprocal: '⚠️ Con queste coppie qualcuno si scambierà il regalo a vicenda (A pesca B e B pesca A). Per evitarlo togli una coppia o aspetta altri partecipanti.',
    impossible: '⛔ Con queste coppie l\'estrazione è impossibile: togli almeno una coppia.'
};

function renderWarning(check) {
    const text = WARNINGS[check];
    pairsWarning.textContent = text || '';
    pairsWarning.classList.toggle('hidden', !text);
    pairsWarning.classList.toggle('is-blocking', check === 'impossible');
}

function renderPairs() {
    if (pairs.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'pairs-empty';
        empty.textContent = 'Nessuna coppia: tutti possono pescare tutti.';
        pairsList.replaceChildren(empty);
        return;
    }
    pairsList.replaceChildren(...pairs.map(([a, b], i) => {
        const li = document.createElement('li');
        li.className = 'pair-chip';
        const label = document.createElement('span');
        label.textContent = `${a} ✕ ${b}`;
        const remove = document.createElement('button');
        remove.dataset.index = i;
        remove.setAttribute('aria-label', `Rimuovi ${a} e ${b}`);
        remove.textContent = '×';
        li.append(label, remove);
        return li;
    }));
}

function renderParticipants(joined) {
    if (joined.length === 0) {
        participantsList.innerHTML = '<p class="loading">Nessun partecipante ancora...</p>';
        return;
    }
    participantsList.replaceChildren(...joined.map(p => {
        const item = document.createElement('div');
        item.className = 'participant-item' + (p.online ? '' : ' offline');
        item.textContent = p.name + (p.name === myName ? ' (tu)' : '');
        return item;
    }));
}

function updateAdminPanel() {
    adminPanel.classList.toggle('hidden', !isAdmin);
    waitingPanel.classList.toggle('hidden', isAdmin);
    updateResetBtn();
}
