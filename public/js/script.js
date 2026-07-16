const socket = io();

socket.on("connect", () => {
  console.log("socket connected (client)", socket.id);
});

// Create a small debug box to list connected markers/last coords
const debugBox = document.createElement('div');
debugBox.id = 'debug-box';
Object.assign(debugBox.style, {
  position: 'fixed',
  right: '8px',
  top: '8px',
  background: 'rgba(0,0,0,0.6)',
  color: '#fff',
  padding: '8px',
  fontSize: '12px',
  zIndex: 1000,
  maxHeight: '40vh',
  overflow: 'auto'
});
document.body.appendChild(debugBox);

function updateDebugBox() {
  const rows = Object.keys(markers).map(id => {
    const m = markers[id];
    const latlng = m.getLatLng ? m.getLatLng() : {lat: 0, lng:0};
    return `<div><b>${id.slice(0,6)}</b>: ${latlng.lat.toFixed(5)}, ${latlng.lng.toFixed(5)}</div>`;
  });
  const conn = socket.connected ? `connected (${socket.id.slice(0,6)})` : 'disconnected';
  const geo = watchId !== null ? 'watching' : 'not-watching';
  debugBox.innerHTML = `<div><b>Socket: ${conn}</b><br><b>Geolocation: ${geo}</b><br><b>Markers (${rows.length})</b></div>` + rows.join('');
}

// small helper: deterministic jitter based on socket id so two identical coords won't fully overlap
function jitterLatLng(lat, lng, id) {
  // convert first 6 chars of id to number
  let seed = 0;
  for (let i = 0; i < Math.min(6, id.length); i++) seed = seed * 31 + id.charCodeAt(i);
  // small jitter in degrees (~ up to ~10 meters)
  const jitter = (seed % 1000) / 10000000; // ~0.0001 max
  const sign = ((seed >> 3) % 2) ? 1 : -1;
  return [lat + sign * jitter, lng + ((seed >> 2) % 2 ? jitter : -jitter)];
}

let watchId = null;

function startWatch() {
  if (!navigator.geolocation) return console.error("No geolocation");

  const options = { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 };

  const success = (pos) => {
    const { latitude, longitude, accuracy } = pos.coords;
    console.log("Geolocation update:", latitude, longitude, "accuracy:", accuracy);
    socket.emit("send-Location", { latitude, longitude, accuracy });
  };

  const error = (err) => {
    console.error("Geolocation error:", err.code, err.message);
    // keep watching for recoverable errors; handle permission denial explicitly
    if (err.code === err.PERMISSION_DENIED) {
      console.error('Permission denied for geolocation.');
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
    }
  };

  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = navigator.geolocation.watchPosition(success, error, options);
}

startWatch();

const map = L.map("map").setView([0, 0], 16);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; <a href=\"https://www.linkedin.com/in/chhavi-choudhary-62930431a/\">Made by chhavi</a>"
}).addTo(map);

const markers  = {}; 

socket.on("recieve-location", (data) => {
  console.log("recieve-location event:", data);
  const { id, latitude, longitude } = data;
    // If multiple devices report the exact same coordinates (coarse/IP geolocation),
    // jitter slightly so markers are visible separately.
    let [latUsed, lngUsed] = [latitude, longitude];
    // detect exact overlap with any existing marker
    const overlap = Object.keys(markers).some(otherId => {
      const m = markers[otherId];
      if (!m.getLatLng) return false;
      const ll = m.getLatLng();
      return Math.abs(ll.lat - latitude) < 0.000001 && Math.abs(ll.lng - longitude) < 0.000001;
    });
    if (overlap) {
      [latUsed, lngUsed] = jitterLatLng(latitude, longitude, id);
    }

    map.setView([latUsed, lngUsed]);
    if (markers[id]) {
        markers[id].setLatLng([latUsed, lngUsed]);
    } else {
        markers[id] = L.marker([latUsed, lngUsed]).addTo(map);
    }
    updateDebugBox();
});

// when connecting, receive the current list of locations so we render all markers
socket.on('current-locations', (locs) => {
  console.log('current-locations:', locs);
  Object.keys(locs).forEach(id => {
    const d = locs[id];
    // reuse same logic as recieve-location
    const latitude = d.latitude, longitude = d.longitude;
    let [latUsed, lngUsed] = [latitude, longitude];
    const overlap = Object.keys(markers).some(otherId => {
      const m = markers[otherId];
      if (!m.getLatLng) return false;
      const ll = m.getLatLng();
      return Math.abs(ll.lat - latitude) < 0.000001 && Math.abs(ll.lng - longitude) < 0.000001;
    });
    if (overlap) [latUsed, lngUsed] = jitterLatLng(latitude, longitude, id);

    if (markers[id]) {
      markers[id].setLatLng([latUsed, lngUsed]);
    } else {
      markers[id] = L.marker([latUsed, lngUsed]).addTo(map);
    }
  });
  updateDebugBox();
});

socket.on("user-disconnected", (id) => {
    if (markers[id]) {
        map.removeLayer(markers[id]);
        delete markers[id];
    }
});