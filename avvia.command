#!/bin/zsh
# Doppio click: avvia Secret Santa + ngrok. Chiudi questa finestra (o Ctrl+C) per spegnere tutto.
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.nvm/versions/node/v22.20.0/bin:/opt/homebrew/bin:$PATH"

# Spegne eventuali avvii precedenti rimasti accesi
lsof -ti:3000 -sTCP:LISTEN | xargs kill 2>/dev/null
pkill -x ngrok 2>/dev/null
sleep 0.5

node server.js &
SERVER=$!
ngrok http 3000 --log=stdout > /dev/null &
NGROK=$!
trap 'kill $SERVER $NGROK 2>/dev/null; echo "\nSpento."; exit' INT TERM HUP EXIT

# Aspetta il link pubblico di ngrok
URL=""
for i in {1..20}; do
  URL=$(curl -s localhost:4040/api/tunnels | grep -o 'https://[^"]*' | head -1)
  [ -n "$URL" ] && break
  sleep 0.5
done

echo ""
echo "🎄 Secret Santa acceso!"
echo "🔗 Link da mandare a tutti:  ${URL:-(ngrok non partito, controlla la connessione)}"
echo "🏠 Stessa rete Wi-Fi:        http://$(ipconfig getifaddr en0):3000"
echo ""
echo "Entra per primo per essere admin. Per mandarlo al cell: tasto 📲 Condividi link in fondo alla pagina → AirDrop."
echo "Chiudi questa finestra per spegnere tutto."
[ -n "$URL" ] && printf %s "$URL" | pbcopy && echo "(link copiato negli appunti)" && open -a Safari "$URL"

wait
