const socket = io();

let isAdmin = false;
let isRegistered = false;
let currentScreen = 'name';

// Coppie proibite (non possono mai essere assegnate)
const forbiddenPairs = [
    ['Riccardo', 'Giulia'],
    ['Lorenzo', 'Nicole'],
    ['Tommaso', 'Aurora'],
    ['Nicole', 'Aurora']
];

// Elementi DOM
const nameScreen = document.getElementById('nameScreen');
const mainScreen = document.getElementById('mainScreen');
const resultScreen = document.getElementById('resultScreen');
const nameInput = document.getElementById('nameInput');
const connectBtn = document.getElementById('connectBtn');
const errorMessage = document.getElementById('errorMessage');
const participantsList = document.getElementById('participantsList');
const adminPanel = document.getElementById('adminPanel');
const waitingPanel = document.getElementById('waitingPanel');
const startBtn = document.getElementById('startBtn');
const assignedName = document.getElementById('assignedName');

// Gestione connessione
connectBtn.addEventListener('click', () => {
    const name = nameInput.value.trim();
    if (name === '') {
        showError('Inserisci un nome!');
        return;
    }
    
    socket.emit('registerName', name);
});

// Invio con Enter
nameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        connectBtn.click();
    }
});

// Eventi Socket.IO
socket.on('isAdmin', (admin) => {
    isAdmin = admin;
    console.log('Sei admin:', admin);
});

socket.on('registered', () => {
    isRegistered = true;
    showScreen('main');
    errorMessage.textContent = '';
});

socket.on('error', (message) => {
    showError(message);
});

socket.on('participantsList', (participants) => {
    updateParticipantsList(participants);
});

socket.on('secretSanta', (name) => {
    showResult(name);
});

socket.on('assignmentComplete', () => {
    if (isAdmin) {
        console.log('Assegnazione completata!');
    }
});

// Funzioni di utilità
function showError(message) {
    errorMessage.textContent = message;
    setTimeout(() => {
        errorMessage.textContent = '';
    }, 5000);
}

function showScreen(screen) {
    nameScreen.classList.add('hidden');
    mainScreen.classList.add('hidden');
    resultScreen.classList.add('hidden');
    
    if (screen === 'name') {
        nameScreen.classList.remove('hidden');
    } else if (screen === 'main') {
        mainScreen.classList.remove('hidden');
        updateAdminPanel();
    } else if (screen === 'result') {
        resultScreen.classList.remove('hidden');
    }
}

function updateParticipantsList(participants) {
    if (participants.length === 0) {
        participantsList.innerHTML = '<p class="loading">Nessun partecipante ancora...</p>';
        return;
    }
    
    participantsList.innerHTML = participants.map(name => 
        `<div class="participant-item">${name}</div>`
    ).join('');
}

function updateAdminPanel() {
    if (isAdmin) {
        adminPanel.classList.remove('hidden');
        waitingPanel.classList.add('hidden');
        
        startBtn.addEventListener('click', () => {
            socket.emit('startAssignment', forbiddenPairs);
            startBtn.disabled = true;
            startBtn.textContent = '⏳ Elaborazione...';
        });
    } else {
        adminPanel.classList.add('hidden');
        waitingPanel.classList.remove('hidden');
    }
}

function showResult(name) {
    assignedName.textContent = name;
    showScreen('result');
}

// Gestione riconnessione
socket.on('connect', () => {
    console.log('Connesso al server');
    if (isRegistered) {
        // Se già registrato, richiedi la lista aggiornata
        socket.emit('getParticipantsList');
    }
});

socket.on('disconnect', () => {
    console.log('Disconnesso dal server');
});

