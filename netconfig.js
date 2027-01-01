/* Gemeinsame Netzwerk-Einstellungen für alle Multiplayer-Spiele (PeerJS).
   Einbinden NACH dem PeerJS-Script:  <script src="netconfig.js"></script>
   Ohne TURN-Relay scheitert die Verbindung oft, sobald die Geräte in verschiedenen
   Netzen sind (Mobilfunk, Firmen-WLAN, Gast-WLAN). */
(function () {
  if (!window.Peer) return;

  // Eigene TURN-Zugangsdaten hier eintragen (z. B. kostenloses Konto bei metered.ca):
  // { urls: ['turn:DEIN-SERVER:80', 'turn:DEIN-SERVER:443?transport=tcp'], username: '...', credential: '...' }
  var EIGENE_TURN_SERVER = [];

  var CFG = {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'],
          username: 'openrelayproject', credential: 'openrelayproject' }
      ].concat(EIGENE_TURN_SERVER)
    }
  };

  // Metered-TURN: Zugangsdaten werden beim Laden der Seite automatisch abgerufen.
  // Wichtig: Die API liegt auf <app-name>.metered.live (NICHT .metered.ca, das ist nur Dashboard/Doku).
  var METERED_APP = 'tiefseevogel';
  var METERED_KEY = '75c6d8ca90b7244e434185d6da0d1e908bef';
  var meteredStatus = 'Metered: wird geladen …';
  var ready = Promise.resolve();
  try {
    ready = fetch('https://' + METERED_APP + '.metered.live/api/v1/turn/credentials?apiKey=' + METERED_KEY)
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (list) {
        if (Array.isArray(list) && list.length) {
          CFG.config.iceServers = [{ urls: 'stun:stun.l.google.com:19302' }].concat(list, EIGENE_TURN_SERVER);
          meteredStatus = 'Metered: ' + list.length + ' Server geladen.';
        } else meteredStatus = 'Metered: Antwort ohne Server.';
      })
      .catch(function (e) { meteredStatus = 'Metered-Abruf fehlgeschlagen (' + (e && e.message || e) + ').'; });
  } catch (e) { meteredStatus = 'Metered-Abruf nicht möglich.'; }

  var Base = window.Peer;
  class PeerMitRelay extends Base {
    constructor(a, b) {
      if (a && typeof a === 'object') { b = a; a = undefined; }
      super(a, Object.assign({}, CFG, b || {}));
    }
  }
  window.Peer = PeerMitRelay;
  window.PEER_NETCFG = true;

  /* Netzwerktest: zeigt, ob STUN/TURN (Relay) erreichbar sind */
  window.netDiag = function () {
    return ready.then(function () {
      return new Promise(function (resolve) {
        var n = { host: 0, srflx: 0, relay: 0 }, pc, fin = false, t;
        function done() {
          if (fin) return; fin = true; clearTimeout(t); try { pc.close(); } catch (e) {}
          var s = CFG.config.iceServers.length + ' Server konfiguriert. ' + meteredStatus + ' ';
          if (n.relay) resolve('✓ Relay erreichbar (' + s + 'Relay-Kandidaten: ' + n.relay + ')');
          else if (n.srflx) resolve('⚠ Nur STUN erreichbar, kein Relay. Zugangsdaten ungültig oder Relay blockiert. ' + s);
          else resolve('✗ Keine Server erreichbar (Netzwerk/Firewall blockiert WebRTC). ' + s);
        }
        try { pc = new RTCPeerConnection({ iceServers: CFG.config.iceServers }); }
        catch (e) { resolve('✗ WebRTC wird von diesem Browser nicht unterstützt.'); return; }
        pc.createDataChannel('t');
        pc.onicecandidate = function (e) {
          if (!e.candidate) { done(); return; }
          var m = / typ (\w+)/.exec(e.candidate.candidate);
          if (m) n[m[1]] = (n[m[1]] || 0) + 1;
        };
        t = setTimeout(done, 7000);
        pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(done);
      });
    });
  };

})();
