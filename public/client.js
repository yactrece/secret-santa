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
function showError(message) {
    errorMessage.textContent = message;
    setTimeout(() => { errorMessage.textContent = ''; }, 5000);
}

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
