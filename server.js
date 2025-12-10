const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve file statici dalla cartella public
app.use(express.static(path.join(__dirname, 'public')));

// Memorizza i partecipanti connessi
const participants = new Map(); // socketId -> { name, socketId }
let adminSocketId = null;
let assignmentStarted = false;
let assignments = new Map(); // name -> assignedName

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
  const names = Array.from(participants.values()).map(p => p.name);
  
  if (names.length < 2) {
    return null; // Serve almeno 2 persone
  }

  // Crea una copia mescolata dei nomi
  let shuffled = [...names];
  
  // Mescola finché nessuno ha se stesso e non ci sono coppie proibite
  let valid = false;
  let attempts = 0;
  const maxAttempts = 1000; // Aumentato per dare più possibilità con le restrizioni
  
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

io.on('connection', (socket) => {
  console.log('Nuovo utente connesso:', socket.id);
  
  // Il primo utente diventa admin
  if (adminSocketId === null) {
    adminSocketId = socket.id;
    socket.emit('isAdmin', true);
    console.log('Admin impostato:', socket.id);
  }
  
  // Invia la lista dei partecipanti connessi
  socket.emit('participantsList', Array.from(participants.values()).map(p => p.name));
  
  // Gestione registrazione nome
  socket.on('registerName', (name) => {
    if (assignmentStarted) {
      socket.emit('error', 'Le assegnazioni sono già iniziate!');
      return;
    }
    
    if (!name || name.trim() === '') {
      socket.emit('error', 'Il nome non può essere vuoto!');
      return;
    }
    
    // Controlla se il nome è già stato preso
    const nameExists = Array.from(participants.values()).some(p => 
      p.name.toLowerCase() === name.trim().toLowerCase()
    );
    
    if (nameExists) {
      socket.emit('error', 'Questo nome è già stato preso!');
      return;
    }
    
    participants.set(socket.id, { name: name.trim(), socketId: socket.id });
    console.log(`Utente registrato: ${name.trim()} (${socket.id})`);
    
    // Notifica tutti i client della nuova lista
    io.emit('participantsList', Array.from(participants.values()).map(p => p.name));
    socket.emit('registered', true);
  });
  
  // Gestione avvio assegnazione (solo admin)
  socket.on('startAssignment', (forbiddenPairs = []) => {
    if (socket.id !== adminSocketId) {
      socket.emit('error', 'Solo l\'admin può avviare le assegnazioni!');
      return;
    }
    
    if (assignmentStarted) {
      socket.emit('error', 'Le assegnazioni sono già state avviate!');
      return;
    }
    
    if (participants.size < 2) {
      socket.emit('error', 'Servono almeno 2 partecipanti!');
      return;
    }
    
    assignmentStarted = true;
    assignments = assignSecretSanta(forbiddenPairs);
    
    if (!assignments) {
      socket.emit('error', 'Errore nell\'assegnazione! Impossibile rispettare tutte le restrizioni con i partecipanti attuali.');
      assignmentStarted = false;
      return;
    }
    
    console.log('Assegnazioni completate:', Array.from(assignments.entries()));
    if (forbiddenPairs.length > 0) {
      console.log('Coppie proibite rispettate:', forbiddenPairs);
    }
    
    // Invia a ciascun partecipante il suo Secret Santa
    participants.forEach((participant, socketId) => {
      const assignedName = assignments.get(participant.name);
      io.to(socketId).emit('secretSanta', assignedName);
    });
    
    // Notifica l'admin che è completato
    socket.emit('assignmentComplete');
  });
  
  // Gestione disconnessione
  socket.on('disconnect', () => {
    console.log('Utente disconnesso:', socket.id);
    
    // Se era l'admin, assegna il prossimo come admin
    if (socket.id === adminSocketId) {
      participants.delete(socket.id);
      const remainingParticipants = Array.from(participants.keys());
      if (remainingParticipants.length > 0) {
        adminSocketId = remainingParticipants[0];
        io.to(adminSocketId).emit('isAdmin', true);
        console.log('Nuovo admin:', adminSocketId);
      } else {
        adminSocketId = null;
      }
    } else {
      participants.delete(socket.id);
    }
    
    // Reset se tutti si disconnettono
    if (participants.size === 0) {
      assignmentStarted = false;
      assignments.clear();
    }
    
    // Aggiorna la lista per tutti
    io.emit('participantsList', Array.from(participants.values()).map(p => p.name));
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server avviato su http://localhost:${PORT}`);
  console.log('Il primo utente che si connette diventerà admin');
});

