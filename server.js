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

// Impostazioni scelte dall'admin prima dell'estrazione
const settings = { budget: 10, pairs: [] }; // pairs: [[nomeA, nomeB], ...] mai abbinati
const MAX_NAME = 30;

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
  const maxAttempts = 21000;
  // Primi 20000 tentativi: niente scambi reciproci (A->B e B->A).
  // Se nel gruppo è impossibile, i successivi 1000 li permettono.
  const reciprocalAttempts = 20000;
  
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
    }) && new Set(shuffled).size === names.length; // nessuno pescato due volte
    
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
  return Array.from(players.entries()).map(([name, p]) => ({ name, online: !!p.socketId }));
}

function broadcastRoster() {
  io.emit('roster', roster());
}

// Nome già registrato con grafia diversa (Tommaso / tommaso)
function findName(name) {
  const key = name.toLowerCase();
  return Array.from(players.keys()).find(n => n.toLowerCase() === key);
}

// Coppie valide: due nomi diversi, entrambi registrati, senza doppioni
function cleanPairs(pairs) {
  const seen = new Set();
  return (Array.isArray(pairs) ? pairs : []).filter(pair => {
    if (!Array.isArray(pair) || pair.length !== 2) return false;
    const [a, b] = pair;
    if (a === b || !players.has(a) || !players.has(b)) return false;
    const key = [a, b].sort().join('\u0000');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Prova l'estrazione con le impostazioni attuali, per avvisare l'admin prima dell'avvio:
// 'ok' | 'reciprocal' (scambio A<->B inevitabile) | 'impossible' | null (meno di 2 persone)
function checkSettings() {
  if (players.size < 2) return null;
  const trial = assignSecretSanta(cleanPairs(settings.pairs));
  if (!trial) return 'impossible';
  for (const [giver, receiver] of trial) {
    if (trial.get(receiver) === giver) return 'reciprocal';
  }
  return 'ok';
}

function adminView() {
  return { ...settings, check: checkSettings() };
}

function sendSettingsToAdmin() {
  const admin = adminName && players.get(adminName);
  if (admin && admin.socketId) io.to(admin.socketId).emit('settings', adminView());
}

function setAdmin(name) {
  adminName = name;
  clearTimeout(adminTimer);
  players.forEach((p, n) => {
    if (p.socketId) io.to(p.socketId).emit('isAdmin', n === adminName);
  });
  sendSettingsToAdmin();
}

io.on('connection', (socket) => {
  console.log('Nuovo utente connesso:', socket.id);
  socket.emit('roster', roster());
  socket.emit('budget', settings.budget);

  // Registrazione o rientro (stesso nome + token salvato nel browser)
  socket.on('registerName', (data) => {
    const raw = data && typeof data.name === 'string' ? data.name.trim() : '';
    const token = data && data.token;

    if (!raw) {
      socket.emit('error', 'Il nome non può essere vuoto!');
      return;
    }
    if (raw.length > MAX_NAME) {
      socket.emit('error', `Nome troppo lungo (max ${MAX_NAME} caratteri)!`);
      return;
    }

    const name = findName(raw) || raw;
    if (socket.data.name && socket.data.name !== name && players.has(socket.data.name)) {
      socket.emit('error', `Sei già entrato come ${socket.data.name}!`);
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
    if (!assignmentStarted) sendSettingsToAdmin();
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
    io.sockets.sockets.forEach(s => { if (s.data.name !== name) s.data.name = null; });
    assignments = new Map();
    assignmentStarted = false;
    clearTimeout(adminTimer);
    console.log('Partita ricominciata da', name);
    io.emit('reset', name);
    broadcastRoster();
    sendSettingsToAdmin();
  });

  // Impostazioni (solo admin, prima dell'estrazione): budget e coppie vietate
  socket.on('updateSettings', (data) => {
    if (!socket.data.name || socket.data.name !== adminName) {
      socket.emit('error', 'Solo l\'admin può cambiare le impostazioni!');
      return;
    }
    if (assignmentStarted) {
      socket.emit('error', 'Le assegnazioni sono già state avviate!');
      return;
    }
    const budget = Number(data && data.budget);
    if (!Number.isInteger(budget) || budget < 1 || budget > 1000) {
      socket.emit('error', 'Budget non valido (da 1 a 1000 €)!');
      socket.emit('settings', adminView());
      return;
    }
    settings.budget = budget;
    settings.pairs = cleanPairs(data.pairs);
    io.emit('budget', settings.budget);
    socket.emit('settings', adminView());
  });

  // Uscita volontaria prima dell'estrazione (es. nome sbagliato)
  socket.on('leave', () => {
    const name = socket.data.name;
    if (!name || assignmentStarted) return;
    players.delete(name);
    socket.data.name = null;
    settings.pairs = cleanPairs(settings.pairs);
    if (adminName === name) {
      const online = Array.from(players.entries()).find(([, p]) => p.socketId);
      setAdmin(online ? online[0] : players.keys().next().value || null);
    }
    else sendSettingsToAdmin();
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
    assignments = assignSecretSanta(cleanPairs(settings.pairs));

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

