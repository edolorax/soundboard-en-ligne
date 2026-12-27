const page = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let id = 0;
const run = expression => new Promise((ok, no) => {
  const n = ++id;
  const on = e => {
    const m = JSON.parse(e.data);
    if (m.id !== n) return;
    ws.removeEventListener('message', on);
    m.result?.exceptionDetails ? no(new Error(JSON.stringify(m.result.exceptionDetails))) : ok(m.result.result.value);
  };
  ws.addEventListener('message', on);
  ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } }));
});
const until = async (label, expression) => {
  for (let i = 0; i < 40; i++) { if (await run(expression)) return console.log('OK', label); await new Promise(r => setTimeout(r, 500)); }
  throw new Error('Échec : ' + label);
};
await until('site affiché', `location.href.startsWith('https://edolorax.github.io/soundboard-en-ligne/') && !!document.querySelector('.card')`);
await run(`document.querySelector('.pad').click()`);
await until('son joué', `!!document.querySelector('.pad.playing')`);
await until('fichier enregistré', `SoundboardAndroid.save('essai é.wav', btoa('RIFFtest'))`);
await run(`location.href = 'file:///etc/hosts'`);
await until('reste sur le site', `location.host === 'edolorax.github.io'`);
ws.close();
