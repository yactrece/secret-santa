const socket = io();
const STORAGE_KEY = 'secretSanta';

let isAdmin = false;
let myName = null;

// Elementi DOM
const nameScreen = document.getElementById('nameScreen');
const mainScreen = document.getElementById('mainScreen');
const resultScreen = document.getElementById('resultScreen');
const namePicker = document.getElementById('namePicker');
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

// Scelta del nome
namePicker.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-name]');
    if (!btn || btn.disabled) return;
    socket.emit('registerName', { name: btn.dataset.name });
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
    renderNamePicker(roster);
    renderParticipants(roster.filter(p => p.joined));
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

function renderNamePicker(roster) {
    namePicker.replaceChildren(...roster.map(p => {
        const btn = document.createElement('button');
        btn.className = 'name-chip';
        btn.dataset.name = p.name;
        btn.textContent = p.name;
        btn.disabled = p.joined;
        if (p.joined) btn.title = 'Già entrato';
        return btn;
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
