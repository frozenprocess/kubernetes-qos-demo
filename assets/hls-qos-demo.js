// ============================================================================
// Configuration Constants
// ============================================================================

const CONFIG = {
  HLS: {
    enableWorker: true,
    lowLatencyMode: false,
    backBufferLength: 3,
    debug: false
  },
  CHART: {
    maxDataPoints: 15,
    targetResolution: 1440
  },
  BITRATE_UNITS: {
    BPS: 'bps',
    KBPS: 'kbps',
    MBPS: 'mbps',
    MB: 'mb'
  }
};

// ============================================================================
// State Management
// ============================================================================

let bitrateUnit = CONFIG.BITRATE_UNITS.BPS;
let statsVisible = true;

// ============================================================================
// Utility Functions
// ============================================================================

/**
 * Formats bitrate value based on the current unit setting
 * @param {number} bitsPerSecond - Bitrate in bits per second
 * @returns {string} Formatted bitrate string
 */
function formatBitrate(bitsPerSecond) {
  if (!bitsPerSecond || isNaN(bitsPerSecond) || bitsPerSecond <= 0) {
    return 'n/a';
  }

  switch (bitrateUnit) {
    case CONFIG.BITRATE_UNITS.KBPS:
      return Math.round(bitsPerSecond / 1000) + ' kbps';
    case CONFIG.BITRATE_UNITS.MBPS:
      return (bitsPerSecond / 1_000_000).toFixed(2) + ' Mbps';
    case CONFIG.BITRATE_UNITS.MB:
      return (bitsPerSecond / 8 / 1_000_000).toFixed(2) + ' MB/s';
    default:
      return Math.round(bitsPerSecond) + ' bps';
  }
}

/**
 * Converts bits per second to the current unit's numeric value
 * @param {number} bitsPerSecond - Bitrate in bits per second
 * @returns {number} Numeric value in current unit
 */
function getBitrateValue(bitsPerSecond) {
  if (!bitsPerSecond || isNaN(bitsPerSecond) || bitsPerSecond <= 0) {
    return 0;
  }

  switch (bitrateUnit) {
    case CONFIG.BITRATE_UNITS.KBPS:
      return bitsPerSecond / 1000;
    case CONFIG.BITRATE_UNITS.MBPS:
      return bitsPerSecond / 1_000_000;
    case CONFIG.BITRATE_UNITS.MB:
      return bitsPerSecond / 8 / 1_000_000;
    default:
      return bitsPerSecond;
  }
}

/**
 * Sets the bitrate unit and updates UI
 * @param {string} unit - The unit to set
 * @param {HTMLElement} btn - The button that triggered the change
 */
function setBitrateUnit(unit, btn) {
  bitrateUnit = unit;

  // Update button states
  const btnGroup = btn.closest('.btn-group');
  if (btnGroup) {
    btnGroup.querySelectorAll('.btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }

  // Refresh all charts
  document.querySelectorAll('canvas').forEach(canvas => {
    const chart = Chart.getChart(canvas);
    if (chart) {
      chart.data.labels = [];
      chart.data.datasets[0].data = [];
      chart.update();
    }
  });
}

/**
 * Creates a new Chart.js instance for bandwidth monitoring
 * @param {HTMLCanvasElement} canvas - Canvas element for the chart
 * @returns {Chart|null} Chart instance or null if creation failed
 */
function createChart(canvas) {
  if (!(canvas instanceof HTMLCanvasElement)) {
    console.error("Chart canvas missing or invalid:", canvas);
    return null;
  }

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("Failed to get 2D context");
    return null;
  }

  return new Chart(ctx, {
    type: "line",
    data: {
      labels: [],
      datasets: [{
        label: "Bandwidth",
        data: [],
        borderWidth: 0.1,
        tension: 0.3,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: true,
      scales: {
        x: { display: true },
        y: { beginAtZero: true }
      },
      plugins: {
        legend: { display: true }
      }
    }
  });
}

/**
 * Creates a new HLS.js instance with default configuration
 * @returns {Hls} HLS instance
 */
function createHlsInstance() {
  return new Hls(CONFIG.HLS);
}

// ============================================================================
// Player Management
// ============================================================================

/**
 * Calculates buffer ahead of current playback position
 * @param {HTMLVideoElement} videoEl - Video element
 * @returns {number} Buffer time in seconds
 */
function calculateBufferAhead(videoEl) {
  const buffered = videoEl.buffered;
  if (buffered.length === 0) return 0;
  
  const currentTime = videoEl.currentTime || 0;
  return buffered.end(buffered.length - 1) - currentTime;
}

/**
 * Updates the video statistics display
 * @param {Object} player - Player object with videoEl, hls, etc.
 */
function updateStats(player) {
  const card = player.videoEl.closest('.card');
  const statsEl = card?.querySelector('.video-stats');
  if (!statsEl || !player.hls) return;

  const { videoEl, hls } = player;
  const time = videoEl.currentTime || 0;
  const bufferAhead = calculateBufferAhead(videoEl);
  
  // Get current level info
  const currentLevel = hls.levels[hls.currentLevel];
  const resolution = currentLevel?.height || 'n/a';
  const bitrate = currentLevel?.bitrate || 0;
  const bandwidthEst = hls.bandwidthEstimate || 0;

  statsEl.innerHTML = `
    <ul class="list-group list-group-flush small">
      <li class="list-group-item d-flex justify-content-between">
        <span>Time</span>
        <span class="fw-monospace">${time.toFixed(2)}s</span>
      </li>
      <li class="list-group-item d-flex justify-content-between">
        <span>Resolution</span>
        <span class="fw-monospace">
          ${resolution}${resolution !== 'n/a' ? 'p' : ''}
        </span>
      </li>
      <li class="list-group-item d-flex justify-content-between">
        <span>Bitrate</span>
        <span class="fw-monospace">${formatBitrate(bitrate)}</span>
      </li>
      <li class="list-group-item d-flex justify-content-between">
        <span>Bandwidth Est</span>
        <span class="badge bg-warning text-dark">${formatBitrate(bandwidthEst)}</span>
      </li>
      <li class="list-group-item d-flex justify-content-between">
        <span>Buffer</span>
        <span class="fw-monospace">${bufferAhead.toFixed(2)}s</span>
      </li>
    </ul>
  `;
}

/**
 * Updates the chart with new bandwidth data
 * @param {Object} player - Player object with chart and hls
 */
function updateChart(player) {
  if (!player.chart || !player.hls) return;

  const bandwidthEst = player.hls.bandwidthEstimate || 0;
  const value = getBitrateValue(bandwidthEst);

  player.chart.data.labels.push('');
  player.chart.data.datasets[0].data.push(value);

  // Maintain max data points
  if (player.chart.data.labels.length > CONFIG.CHART.maxDataPoints) {
    player.chart.data.labels.shift();
    player.chart.data.datasets[0].data.shift();
  }

  player.chart.update();
}

/**
 * Sets the active button in a button group
 * @param {HTMLElement} container - Container with buttons
 * @param {HTMLElement} activeButton - Button to mark as active
 */
function setActiveButton(container, activeButton) {
  container.querySelectorAll('button').forEach(btn => btn.classList.remove('active'));
  activeButton?.classList.add('active');
}

/**
 * Handles quality level button clicks
 * @param {Object} player - Player object
 * @param {HTMLElement} buttonsContainer - Container with quality buttons
 * @param {HTMLElement} btn - Clicked button
 */
function handleQualityButtonClick(player, buttonsContainer, btn) {
  setActiveButton(buttonsContainer, btn);
  
  const level = parseInt(btn.getAttribute('data-level'), 10);
  if (level >= 0 && level < player.hls.levels.length) {
    player.hls.currentLevel = level;
  } else {
    player.hls.currentLevel = -1; // Auto
  }
}

/**
 * Creates quality level buttons for the player
 * @param {Object} player - Player object
 * @param {HTMLElement} buttonsContainer - Container for buttons
 */
function createQualityButtons(player, buttonsContainer) {
  // Clear existing buttons except Auto
  buttonsContainer.innerHTML = '<button type="button" class="btn btn-outline-primary active" data-level="-1">Auto</button>';
  
  // Add buttons for each quality level
  player.hls.levels.forEach((level, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-outline-primary';
    button.setAttribute('data-level', index);
    
    const label = level.height ? `${level.height}p` : `Level ${index}`;
    button.textContent = label;
    button.title = `${label} - ${formatBitrate(level.bitrate)}`;
    
    button.addEventListener('click', () => {
      handleQualityButtonClick(player, buttonsContainer, button);
    });
    
    buttonsContainer.appendChild(button);
  });
  
  buttonsContainer.style.display = 'flex';
}

/**
 * Sets up quality selection buttons for a player
 * @param {Object} player - Player object
 * @param {string} buttonsId - ID of the buttons container
 */
function setupQualityButtons(player, buttonsId) {
  const buttonsContainer = document.getElementById(buttonsId);
  if (!buttonsContainer) return;

  // Create buttons when manifest is parsed
  player.hls.on(Hls.Events.MANIFEST_PARSED, () => {
    createQualityButtons(player, buttonsContainer);
    
    // Set initial active state
    if (player.hls.currentLevel >= 0) {
      const activeBtn = buttonsContainer.querySelector(`button[data-level="${player.hls.currentLevel}"]`);
      setActiveButton(buttonsContainer, activeBtn);
    }
  });

  // Update active button when level switches (e.g., from ABR)
  player.hls.on(Hls.Events.LEVEL_SWITCHED, () => {
    const currentLevel = player.hls.currentLevel;
    const activeBtn = buttonsContainer.querySelector(`button[data-level="${currentLevel}"]`);
    setActiveButton(buttonsContainer, activeBtn);
  });
}

/**
 * Pins player to a specific resolution
 * @param {Object} player - Player object
 * @param {number} targetHeight - Target resolution height
 */
function pinToResolution(player, targetHeight) {
  player.hls.on(Hls.Events.MANIFEST_PARSED, () => {
    const levels = player.hls.levels;
    for (let i = 0; i < levels.length; i++) {
      if (levels[i].height === targetHeight) {
        player.hls.currentLevel = i;
        break;
      }
    }
  });
}

/**
 * Initializes and attaches a player to its video element
 * @param {Array} players - Array of player objects
 */
function attachPlayers(players) {
  players.forEach((player, index) => {
    const buttonsId = `quality-buttons${index + 1}`;
    
    // Setup quality buttons
    setupQualityButtons(player, buttonsId);

    // Load source and attach media
    player.hls.loadSource(player.src);
    player.hls.attachMedia(player.videoEl);

    // Pin to target resolution if needed
    if (player.pinTo1440p) {
      pinToResolution(player, CONFIG.CHART.targetResolution);
    }

    // Update stats and chart when fragment loads
    player.hls.on(Hls.Events.FRAG_LOADED, () => {
      updateStats(player);
      updateChart(player);
    });

    // Start muted autoplay
    player.videoEl.muted = true;
    player.hls.on(Hls.Events.MANIFEST_PARSED, () => {
      player.videoEl.play().catch(() => {
        // Silently handle autoplay failures
      });
    });
  });

  // Cleanup on page unload
  window.addEventListener('beforeunload', () => {
    players.forEach(player => {
      if (player.timer) clearInterval(player.timer);
      if (player.hls) player.hls.destroy();
    });
  });
}

/**
 * Resets a player's chart data
 * @param {Object} player - Player object
 */
function resetChart(player) {
  if (player.chart) {
    player.chart.data.labels = [];
    player.chart.data.datasets[0].data = [];
    player.chart.update();
  }
}

/**
 * Reloads a player with a new source URL
 * @param {Object} player - Player object
 * @param {string} src - New source URL
 */
function reloadPlayer(player, src) {
  // Stop old playback
  player.videoEl.pause();

  // Destroy old HLS instance
  if (player.hls) {
    player.hls.destroy();
  }

  // Create new HLS instance
  player.hls = createHlsInstance();
  player.src = src;

  // Reset chart
  resetChart(player);
}

// ============================================================================
// UI Event Handlers
// ============================================================================

/**
 * Toggles visibility of video statistics
 */
function toggleStatsVisibility() {
  statsVisible = !statsVisible;
  document.querySelectorAll('.video-stats').forEach(el => {
    el.classList.toggle('d-none', !statsVisible);
  });
}

/**
 * Handles loading new HLS URLs from input fields
 * @param {Array} players - Array of player objects
 */
function handleLoadHls(players) {
  players.forEach((player, i) => {
    const input = document.getElementById(`hls-url${i + 1}`);
    const src = input?.value.trim();
    if (!src) return;

    reloadPlayer(player, src);
  });

  // Reattach players with new sources
  attachPlayers(players);
}

// ============================================================================
// Initialization
// ============================================================================

window.addEventListener('load', () => {
  // Check HLS support
  if (!Hls.isSupported()) {
    alert('HLS is not supported in this browser. Please use a modern browser.');
    return;
  }

  // Initialize players
  const players = [
    {
      id: 'my-video',
      src: streama + "/main.m3u8",
      pinTo1440p: false,
      chart: createChart(document.getElementById('chart-my-video'))
    },
    {
      id: 'only-1440p',
      src: streamb + "/main.m3u8",
      pinTo1440p: true,
      chart: createChart(document.getElementById('chart-only-1440p'))
    }
  ].map(config => {
    const videoEl = document.getElementById(config.id);
    const hls = createHlsInstance();

    return {
      id: config.id,
      videoEl: videoEl,
      hls: hls,
      src: config.src,
      pinTo1440p: config.pinTo1440p,
      timer: null,
      chart: config.chart
    };
  });

  // Setup stats toggle button
  const statBtn = document.querySelector('.stat');
  if (statBtn) {
    statBtn.onclick = toggleStatsVisibility;
  }

  // Setup load HLS button
  const loadHlsBtn = document.getElementById('load-hls');
  if (loadHlsBtn) {
    loadHlsBtn.onclick = () => handleLoadHls(players);
  }

  // Attach players
  attachPlayers(players);
});
