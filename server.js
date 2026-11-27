const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const crypto = require('crypto');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve file statici dalla cartella public
app.use(express.static(path.join(__dirname, 'public')));

// Chi può partecipare (la pagina mostra questi nomi come pulsanti)
const ALLOWED_NAMES = ['Tommaso', 'Aurora', 'Giorgio', 'Arianna', 'Lorenzo', 'Nicole'];

// Coppie che non possono pescarsi a vicenda
const FORBIDDEN_PAIRS = [
  ['Giorgio', 'Arianna'],
  ['Lorenzo', 'Nicole'],
  ['Tommaso', 'Aurora'],
  ['Nicole', 'Aurora']
];

// Partecipanti registrati, per nome. Restano anche se il telefono si disconnette.
const players = new Map(); // name -> { token, socketId | null }
let adminName = null;
let adminTimer = null;
let assignmentStarted = false;
let assignments = new Map(); // name -> assignedName

const ADMIN_GRACE_MS = 30000; // ponytail: admin offline >30s passa al primo online

// Funzione per verificare se una coppia è proibita
function isForbiddenPair(name1, name2, forbiddenPairs) {
  if (!forbiddenPairs || forbiddenPairs.length === 0) {
    return false;
  }
  
  return forbiddenPairs.some(pair => {
    const [p1, p2] = pair;
    // Controlla in entrambe le direzioni (A->B e B->A sono entrambe proibite)
    return (p1.toLowerCase() === name1.toLowerCase() && p2.toLowerCase() === name2.toLowerCase()) ||
           (p1.toLowerCase() === name2.toLowerCase() && p2.toLowerCase() === name1.toLowerCase());
  });
}

// Funzione per assegnare Secret Santa
function assignSecretSanta(forbiddenPairs = []) {
  const names = Array.from(players.keys());
  
  if (names.length < 2) {
    return null; // Serve almeno 2 persone
  }

  // Crea una copia mescolata dei nomi
  let shuffled = [...names];
  
  // Mescola finché nessuno ha se stesso e non ci sono coppie proibite
  let valid = false;
  let attempts = 0;
  const maxAttempts = 2000;
  // Primi 1000 tentativi: niente scambi reciproci (A->B e B->A).
  // Se nel gruppo è impossibile, i successivi 1000 li permettono.
  const reciprocalAttempts = 1000;
  
  while (!valid && attempts < maxAttempts) {
    // Fisher-Yates shuffle
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    
    // Verifica che nessuno abbia se stesso e che non ci siano coppie proibite
    valid = names.every((name, index) => {
      const assigned = shuffled[index];
      // Non può avere se stesso
      if (name === assigned) {
        return false;
      }
      // Non può essere una coppia proibita
      if (isForbiddenPair(name, assigned, forbiddenPairs)) {
        return false;
      }
      // Niente scambio reciproco
      if (attempts < reciprocalAttempts && shuffled[names.indexOf(assigned)] === name) {
        return false;
      }
      return true;
    });
    attempts++;
  }
  
  if (!valid) {
    // Fallback: algoritmo deterministico che rispetta le restrizioni
    shuffled = [...names];
    // Prova tutte le permutazioni possibili
    const used = new Set();
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      let found = false;
      
      // Cerca un assegnato valido
      for (let j = 0; j < shuffled.length; j++) {
        const candidate = shuffled[j];
        if (candidate !== name && 
            !used.has(candidate) && 
            !isForbiddenPair(name, candidate, forbiddenPairs)) {
          shuffled[i] = candidate;
          used.add(candidate);
          found = true;
          break;
        }
      }
      
      if (!found) {
        // Se non trova una soluzione valida, prova con l'ultimo disponibile
        const remaining = shuffled.filter((n, idx) => 
          idx >= i && n !== name && !isForbiddenPair(name, n, forbiddenPairs)
        );
        if (remaining.length > 0) {
          shuffled[i] = remaining[0];
          used.add(remaining[0]);
        } else {
          // Se ancora non funziona, potrebbe essere impossibile con le restrizioni
          return null;
        }
      }
    }
    
    // Verifica finale
    valid = names.every((name, index) => {
      const assigned = shuffled[index];
      return name !== assigned && !isForbiddenPair(name, assigned, forbiddenPairs);
    });
    
    if (!valid) {
      return null;
    }
  }
  
  // Crea la mappa delle assegnazioni
  const result = new Map();
  names.forEach((name, index) => {
    result.set(name, shuffled[index]);
  });
  
  return result;
}

function roster() {
  return ALLOWED_NAMES.map(name => {
    const p = players.get(name);
    return { name, joined: !!p, online: !!(p && p.socketId) };
  });
}

function broadcastRoster() {
  io.emit('roster', roster());
}

function setAdmin(name) {
  adminName = name;
  clearTimeout(adminTimer);
  players.forEach((p, n) => {
    if (p.socketId) io.to(p.socketId).emit('isAdmin', n === adminName);
  });
}

io.on('connection', (socket) => {
  console.log('Nuovo utente connesso:', socket.id);
  socket.emit('roster', roster());

  // Registrazione o rientro (stesso nome + token salvato nel browser)
  socket.on('registerName', (data) => {
    const name = data && data.name;
    const token = data && data.token;

    if (!ALLOWED_NAMES.includes(name)) {
      socket.emit('error', 'Nome non in lista!');
      return;
    }

    let player = players.get(name);
    if (player) {
      if (player.token !== token) {
        socket.emit('error', 'Questo nome è già stato preso!');
        return;
      }
      player.socketId = socket.id; // rientro
    } else {
      if (assignmentStarted) {
        socket.emit('error', 'Le assegnazioni sono già iniziate!');
        return;
      }
      player = { token: crypto.randomUUID(), socketId: socket.id };
      players.set(name, player);
    }

    socket.data.name = name;
    console.log(`Utente registrato: ${name} (${socket.id})`);

    if (!adminName) adminName = name;
    if (adminName === name) clearTimeout(adminTimer);

    socket.emit('registered', { name, token: player.token });
    socket.emit('isAdmin', adminName === name);
    broadcastRoster();

    if (assignmentStarted && assignments.has(name)) {
      socket.emit('secretSanta', assignments.get(name));
    }
  });

  // Ricomincia da capo (solo admin): tutti tornano alla scelta del nome, l'admin resta dentro
  socket.on('reset', () => {
    const name = socket.data.name;
    if (!name || name !== adminName) {
      socket.emit('error', 'Solo l\'admin può ricominciare!');
      return;
    }
    const admin = players.get(name);
    players.clear();
    players.set(name, admin);
    assignments = new Map();
    assignmentStarted = false;
    clearTimeout(adminTimer);
    console.log('Partita ricominciata da', name);
    io.emit('reset', name);
    broadcastRoster();
  });

  // Uscita volontaria prima dell'estrazione (es. nome sbagliato)
  socket.on('leave', () => {
    const name = socket.data.name;
    if (!name || assignmentStarted) return;
    players.delete(name);
    socket.data.name = null;
    if (adminName === name) setAdmin(players.keys().next().value || null);
    broadcastRoster();
  });

  // Avvio assegnazione (solo admin, divieti presi dal server)
  socket.on('startAssignment', () => {
    if (!socket.data.name || socket.data.name !== adminName) {
      socket.emit('error', 'Solo l\'admin può avviare le assegnazioni!');
      return;
    }

    if (assignmentStarted) {
      socket.emit('error', 'Le assegnazioni sono già state avviate!');
      return;
    }

    if (players.size < 2) {
      socket.emit('error', 'Servono almeno 2 partecipanti!');
      return;
    }

    assignmentStarted = true;
    assignments = assignSecretSanta(FORBIDDEN_PAIRS);

    if (!assignments) {
      socket.emit('error', 'Errore nell\'assegnazione! Impossibile rispettare tutte le restrizioni con i partecipanti attuali.');
      assignmentStarted = false;
      assignments = new Map();
      return;
    }

    console.log(`Assegnazioni completate (${assignments.size} partecipanti)`);

    // Chi è offline lo riceve quando rientra
    players.forEach((p, name) => {
      if (p.socketId) io.to(p.socketId).emit('secretSanta', assignments.get(name));
    });

    socket.emit('assignmentComplete');
  });

  socket.on('disconnect', () => {
    console.log('Utente disconnesso:', socket.id);
    const name = socket.data.name;
    const player = name && players.get(name);
    if (!player || player.socketId !== socket.id) return; // già rientrato da un'altra connessione

    player.socketId = null;
    broadcastRoster();

    if (name === adminName && !assignmentStarted) {
      clearTimeout(adminTimer);
      adminTimer = setTimeout(() => {
        if (players.get(adminName)?.socketId) return;
        const next = Array.from(players.entries()).find(([, p]) => p.socketId);
        if (next) {
          console.log('Nuovo admin:', next[0]);
          setAdmin(next[0]);
        }
      }, ADMIN_GRACE_MS);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server avviato su http://localhost:${PORT}`);
  console.log('Il primo utente che si connette diventerà admin');
});

