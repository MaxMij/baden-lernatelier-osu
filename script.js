/**
 * Osu! Web Clone - Improved Architecture
 * Uses requestAnimationFrame for the game loop and class-based structure.
 */

// --- Constants & Config ---
const CONFIG = {
    AR_MS: 1500,         // Approach Rate in ms (time from spawn to hit)
    FADE_IN: 300,        // Time to fade in
    HIT_WINDOWS: {
        300: 50,
        100: 100,
        50: 150
    },
    HP_MAX: 100,
    HP_DRAIN: 0.1,       // HP lost per frame (simulated)
    HP_BONUS: {
        300: 5,
        100: 2,
        50: 0.5,
        MISS: -10
    }
};

const SOUNDS = {
    HIT_NORMAL: 'hit-normal.wav', // Placeholders
    COMBO_BREAK: 'combo-break.wav'
};

// --- State Management ---
const GAME_STATE = {
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    RESULTS: 'RESULTS'
};

const GURENGE_PATH = [
    { x: 0.32, y: 0.58 },
    { x: 0.44, y: 0.40 },
    { x: 0.56, y: 0.30 },
    { x: 0.70, y: 0.42 },
    { x: 0.58, y: 0.60 },
    { x: 0.44, y: 0.72 },
    { x: 0.32, y: 0.58 },
    { x: 0.26, y: 0.42 },
    { x: 0.38, y: 0.34 },
    { x: 0.52, y: 0.46 },
    { x: 0.66, y: 0.56 },
    { x: 0.52, y: 0.68 },
    { x: 0.38, y: 0.58 },
    { x: 0.24, y: 0.68 },
    { x: 0.18, y: 0.52 },
    { x: 0.34, y: 0.46 },
    { x: 0.50, y: 0.36 },
    { x: 0.66, y: 0.46 },
    { x: 0.82, y: 0.54 },
    { x: 0.66, y: 0.66 },
    { x: 0.50, y: 0.62 },
    { x: 0.34, y: 0.66 },
    { x: 0.22, y: 0.58 },
    { x: 0.40, y: 0.44 },
    { x: 0.58, y: 0.44 },
    { x: 0.76, y: 0.44 },
    { x: 0.64, y: 0.58 },
    { x: 0.48, y: 0.70 },
    { x: 0.36, y: 0.58 },
    { x: 0.54, y: 0.48 },
    { x: 0.70, y: 0.36 },
    { x: 0.82, y: 0.48 }
];

class CursorManager {
    constructor(playArea, cursorElement) {
        this.playArea = playArea;
        this.cursorElement = cursorElement;
        this.isActive = false;
        this.lastRect = null;

        this.handleMouseMove = this.handleMouseMove.bind(this);
        this.handleWindowResize = this.handleWindowResize.bind(this);

        window.addEventListener('mousemove', this.handleMouseMove);
        window.addEventListener('resize', this.handleWindowResize);
    }

    handleWindowResize() {
        this.lastRect = null;
    }

    handleMouseMove(event) {
        if (!this.isActive) return;

        if (!this.lastRect) {
            this.lastRect = this.playArea.getBoundingClientRect();
        }

        const { left, top, right, bottom } = this.lastRect;
        const inside = event.clientX >= left && event.clientX <= right &&
            event.clientY >= top && event.clientY <= bottom;

        if (inside) {
            this.cursorElement.classList.remove('hidden');
            this.cursorElement.style.left = `${event.clientX}px`;
            this.cursorElement.style.top = `${event.clientY}px`;
        } else {
            this.cursorElement.classList.add('hidden');
        }
    }

    activate() {
        this.isActive = true;
        this.lastRect = null;
        this.playArea.classList.add('cursor-hidden');
    }

    deactivate() {
        this.isActive = false;
        this.cursorElement.classList.add('hidden');
        this.playArea.classList.remove('cursor-hidden');
    }
}

class Game {
    constructor() {
        this.state = GAME_STATE.MENU;
        this.audio = new AudioManager();
        this.renderer = new Renderer();
        this.scorer = new ScoreManager();
        this.input = new InputManager(this);
        this.cursor = new CursorManager(
            document.getElementById('play-area'),
            document.getElementById('game-cursor')
        );
        
        this.beatmap = null;
        this.activeObjects = [];
        this.gameLoopId = null;
        this.startTime = 0;
        this.isPaused = false;

        // DOM Elements
        this.elements = {
            homeScreen: document.getElementById('home-screen'),
            gameContainer: document.getElementById('game-container'),
            resultScreen: document.getElementById('result-screen'),
            difficultyMenu: document.getElementById('difficulty-menu'),
            startButton: document.getElementById('start-button'),
            retryButton: document.getElementById('retry-button'),
            homeButton: document.getElementById('home-button'),
            backButton: document.getElementById('back-button'),
            globalBg: document.getElementById('global-background')
        };

        this.initListeners();
        this.loadSongs();
    }

    initListeners() {
        // Menu Navigation
        this.elements.startButton.addEventListener('click', () => {
            this.elements.difficultyMenu.classList.remove('hidden');
        });

        this.elements.backButton.addEventListener('click', () => {
            this.elements.difficultyMenu.classList.add('hidden');
        });

        this.elements.retryButton.addEventListener('click', () => {
            this.restartGame();
        });

        this.elements.homeButton.addEventListener('click', () => {
            this.returnToMenu();
        });

        // Song Selection
        document.querySelectorAll('.song-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const songId = item.dataset.songId;
                this.selectSong(songId);
            });
        });

        // Global Keys
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (this.state === GAME_STATE.PLAYING) {
                    this.returnToMenu();
                } else if (!this.elements.difficultyMenu.classList.contains('hidden')) {
                    this.elements.difficultyMenu.classList.add('hidden');
                }
            }
        });
    }

    loadSongs() {
        this.songs = {
            'classic': {
                id: 'classic',
                title: 'Classic Mode',
                artist: 'Dynamic Difficulty',
                bpm: 120,
                src: null, // No audio, procedurally generated
                bg: 'blackclover.png',
                mode: 'dynamic'
            },
            'demon_slayer': {
                id: 'demon_slayer',
                title: 'Gurenge',
                artist: 'LiSA',
                bpm: 133,
                src: 'DemonSlayer.mp3', // Assumed file
                bg: 'gurenge.png',
                mode: 'pattern' // Fixed pattern based
            }
        };
    }

    selectSong(songId) {
        const song = this.songs[songId];
        if (!song) return;

        // Update Background
        this.elements.globalBg.style.backgroundImage = `url('${song.bg}')`;

        // Start Game
        this.startGame(song);
    }

    startGame(songMetadata) {
        this.state = GAME_STATE.PLAYING;
        
        // UI Transitions
        this.elements.homeScreen.classList.add('hidden');
        this.elements.resultScreen.classList.add('hidden');
        this.elements.gameContainer.classList.remove('hidden');
        this.elements.difficultyMenu.classList.add('hidden');

        // Reset Systems
        this.scorer.reset();
        this.renderer.reset();
        this.activeObjects = [];
        
        // Initialize Beatmap
        this.beatmap = new Beatmap(songMetadata);
        this.beatmap.generate(); // Pre-generate or prepare generator

        // Audio
        this.audio.load(songMetadata.src);
        this.audio.play();
        this.cursor.activate();

        // Loop
        this.startTime = performance.now();
        this.lastFrameTime = this.startTime;
        this.gameLoop();
    }

    restartGame() {
        if (this.beatmap) {
            this.startGame(this.beatmap.metadata);
        }
    }

    returnToMenu() {
        this.state = GAME_STATE.MENU;
        this.audio.stop();
        cancelAnimationFrame(this.gameLoopId);
        this.cursor.deactivate();

        this.elements.gameContainer.classList.add('hidden');
        this.elements.resultScreen.classList.add('hidden');
        this.elements.homeScreen.classList.remove('hidden');
        
        // Reset BG
        this.elements.globalBg.style.backgroundImage = "url('background.png')";
    }

    endGame() {
        this.state = GAME_STATE.RESULTS;
        this.audio.stop();
        cancelAnimationFrame(this.gameLoopId);
        this.cursor.deactivate();

        // Show Results
        this.elements.gameContainer.classList.add('hidden');
        this.elements.resultScreen.classList.remove('hidden');
        
        // Populate stats
        document.getElementById('result-score').textContent = this.scorer.score.toLocaleString();
        document.getElementById('result-max-combo').textContent = this.scorer.maxCombo + 'x';
        document.getElementById('result-accuracy').textContent = this.scorer.accuracy.toFixed(2) + '%';
        document.getElementById('result-grade').textContent = this.scorer.getGrade();
        document.getElementById('result-300').textContent = this.scorer.hits[300];
        document.getElementById('result-100').textContent = this.scorer.hits[100];
        document.getElementById('result-50').textContent = this.scorer.hits[50];
        document.getElementById('result-miss').textContent = this.scorer.hits[0];
    }

    gameLoop() {
        if (this.state !== GAME_STATE.PLAYING) return;

        const now = this.audio.currentTime * 1000; // Convert to ms
        
        // 1. Update Beatmap (Spawn objects)
        const newObjects = this.beatmap.update(now);
        newObjects.forEach(obj => {
            this.activeObjects.push(obj);
            this.renderer.spawnObject(obj);
        });

        // 2. Update Active Objects (Animations, Miss checks)
        this.activeObjects = this.activeObjects.filter(obj => {
            const timeDiff = now - obj.time;

            // Update visual state (approach circle)
            this.renderer.updateObject(obj, now);

            // Check for Miss (passed window)
            if (timeDiff > CONFIG.HIT_WINDOWS[50]) {
                this.handleHit(obj, 0); // 0 score = Miss
                return false; // Remove from active
            }

            return !obj.processed; // Keep if not processed (hit or missed)
        });

        // 3. Check Health
        if (this.scorer.currentHealth <= 0) {
            this.endGame(); // Fail
            return;
        }

        // 4. Check End of Song
        if (this.beatmap.isFinished(now) && this.activeObjects.length === 0) {
            this.endGame(); // Pass
            return;
        }

        this.gameLoopId = requestAnimationFrame(() => this.gameLoop());
    }

    handleHit(object, score, delta = 0) {
        object.processed = true;
        this.scorer.addHit(score);
        this.renderer.showHitResult(object, score, delta);
        
        if (score === 0) {
            // Visual feedback for miss already handled in renderer
        } else {
            this.renderer.removeObject(object);
        }
    }
    
    // Called by InputManager
    attemptHit() {
        if (this.state !== GAME_STATE.PLAYING) return;
        
        const now = this.audio.currentTime * 1000;
        // Find the oldest clickable object
        // Objects are usually sorted by time. We want the one closest to 'now' that hasn't been hit.
        // We strictly filter for objects that are hovered.
        
        const hoveredObject = this.activeObjects.find(obj => obj.isHovered && !obj.processed);
        
        if (hoveredObject) {
            const delta = now - hoveredObject.time;
            const absDelta = Math.abs(delta);
            
            let score = 0;
            if (absDelta <= CONFIG.HIT_WINDOWS[300]) score = 300;
            else if (absDelta <= CONFIG.HIT_WINDOWS[100]) score = 100;
            else if (absDelta <= CONFIG.HIT_WINDOWS[50]) score = 50;
            else score = 0; // Miss click (too early/late but clicked)

            if (score > 0) {
                this.handleHit(hoveredObject, score, delta);
                // Remove from active list immediately so we don't hit it again
                this.activeObjects = this.activeObjects.filter(o => o !== hoveredObject);
            }
        }
    }
}

class Beatmap {
    constructor(metadata) {
        this.metadata = metadata;
        this.objects = [];
        this.nextSpawnIndex = 0;
        this.generatedUntil = 0;
        this.generator = new PatternGenerator();
    }

    generate() {
        // In a real game, this would parse a file.
        // Here we prepare the generator logic.
        this.nextSpawnIndex = 0;
        this.generatedUntil = 0;
    }

    update(currentTime) {
        // Generate ahead by AR + buffer
        const lookAhead = currentTime + CONFIG.AR_MS + 1000;
        
        if (this.generatedUntil < lookAhead) {
            const newObjs = this.generator.generateBatch(this.generatedUntil, lookAhead, this.metadata);
            this.objects.push(...newObjs);
            this.generatedUntil = lookAhead;
        }

        // Return objects that need to spawn NOW
        // Spawn time = ObjectTime - AR
        const spawnReady = [];
        while (this.nextSpawnIndex < this.objects.length) {
            const obj = this.objects[this.nextSpawnIndex];
            if (currentTime >= obj.time - CONFIG.AR_MS) {
                spawnReady.push(obj);
                this.nextSpawnIndex++;
            } else {
                break; // Objects are sorted by time
            }
        }
        return spawnReady;
    }

    isFinished(currentTime) {
        // For dynamic/endless modes, strictly never finished unless we define a limit
        if (this.metadata.mode === 'dynamic') return false;
        // For fixed songs, check if audio is done
        return currentTime > (this.objects[this.objects.length-1]?.time || 0) + 2000;
    }
}

class PatternGenerator {
    constructor() {
        this.currentNumber = 1;
        this.lastPos = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        this.gurengeState = null;
        this.gurengePath = GURENGE_PATH;
    }

    generateBatch(startTime, endTime, metadata) {
        if (metadata?.id === 'demon_slayer') {
            return this.generateGurengeBatch(startTime, endTime, metadata);
        }

        const objects = [];
        const beatInterval = 60000 / metadata.bpm;
        
        // Align start time to beat
        let time = Math.ceil(startTime / beatInterval) * beatInterval;
        if (time < startTime) time += beatInterval;

        while (time < endTime) {
            const pos = this.getNextPosition();
            objects.push({
                id: Date.now() + Math.random(), // unique id
                time: time,
                x: pos.x,
                y: pos.y,
                number: this.currentNumber++,
                isHovered: false,
                processed: false
            });
            
            if (this.currentNumber > 10) this.currentNumber = 1; // Reset count every 10
            time += beatInterval;
        }
        return objects;
    }

    generateGurengeBatch(startTime, endTime, metadata) {
        if (!this.gurengeState) {
            this.gurengeState = {
                nextTime: 0,
                pathIndex: 0,
                phraseProgress: 0,
                phraseIndex: 0,
                restBeats: 0,
                mirror: false,
                phrasePlan: [8, 10, 12, 8],
                speedPlan: [1.4, 1.25, 1.15, 1.3]
            };
            this.gurengeState.currentSpeed = this.gurengeState.speedPlan[0];
        }

        const state = this.gurengeState;
        const beatInterval = 60000 / metadata.bpm;
        const objects = [];

        let time = Math.max(startTime, state.nextTime);
        if (state.nextTime === 0) {
            time = Math.ceil(startTime / beatInterval) * beatInterval + beatInterval;
            state.nextTime = time;
        }

        while (time < endTime) {
            if (state.restBeats > 0) {
                time += beatInterval;
                state.restBeats--;
                continue;
            }

            const pos = this.getGurengePosition(state);
            objects.push({
                id: Date.now() + Math.random(),
                time,
                x: pos.x,
                y: pos.y,
                number: this.currentNumber++,
                isHovered: false,
                processed: false
            });
            this.lastPos = pos;

            if (this.currentNumber > 10) this.currentNumber = 1;

            const phraseLength = state.phrasePlan[state.phraseIndex % state.phrasePlan.length];
            state.phraseProgress++;

            if (state.phraseProgress >= phraseLength) {
                state.phraseProgress = 0;
                state.phraseIndex++;
                state.restBeats = 2 + (state.phraseIndex % 2);
                state.mirror = !state.mirror;
                state.currentSpeed = state.speedPlan[state.phraseIndex % state.speedPlan.length];
            }

            const spawnInterval = beatInterval * state.currentSpeed;
            time += spawnInterval;
        }

        state.nextTime = time;
        return objects;
    }

    getGurengePosition(state) {
        const node = this.gurengePath[state.pathIndex % this.gurengePath.length];
        state.pathIndex++;
        const mirroredX = state.mirror ? 1 - node.x : node.x;
        return this.normalizedToAbsolute(mirroredX, node.y);
    }

    normalizedToAbsolute(nx, ny) {
        const margin = 100;
        const width = Math.max(200, window.innerWidth - margin * 2);
        const height = Math.max(200, window.innerHeight - margin * 2);

        const clampedX = Math.min(Math.max(nx, 0.05), 0.95);
        const clampedY = Math.min(Math.max(ny, 0.1), 0.9);

        return {
            x: margin + clampedX * width,
            y: margin + clampedY * height
        };
    }

    getNextPosition() {
        const margin = 100;
        const width = window.innerWidth - margin * 2;
        const height = window.innerHeight - margin * 2;
        
        // Simple random for now, but avoiding previous spot
        let x, y, dist;
        let attempts = 0;
        do {
            x = margin + Math.random() * width;
            y = margin + Math.random() * height;
            const dx = x - this.lastPos.x;
            const dy = y - this.lastPos.y;
            dist = Math.sqrt(dx*dx + dy*dy);
            attempts++;
        } while ((dist < 100 || dist > 400) && attempts < 10); // Try to keep playable distance

        this.lastPos = { x, y };
        return { x, y };
    }
}

class AudioManager {
    constructor() {
        this.element = document.getElementById('game-audio');
        this.startTime = 0;
        this.manualOffset = 0;
        this.isPlaying = false;
        this.useNative = false;

        this.element.addEventListener('error', () => this.fallbackToManual(true));
    }

    load(src) {
        this.stop();
        if (src) {
            this.element.src = src;
            this.useNative = true;
            this.element.load();
        } else {
            this.element.removeAttribute('src');
            this.useNative = false;
        }
        this.manualOffset = 0;
    }

    play() {
        this.isPlaying = true;
        if (this.useNative) {
            const playPromise = this.element.play();
            if (playPromise && typeof playPromise.catch === 'function') {
                playPromise.catch(() => this.fallbackToManual(true));
            }
            this.startTime = performance.now() - (this.element.currentTime * 1000);
        }

        if (!this.useNative) {
            this.startManualClock(this.manualOffset);
        }
    }

    stop() {
        this.isPlaying = false;
        this.element.pause();
        try {
            this.element.currentTime = 0;
        } catch (e) {
            // Some browsers block setting currentTime before metadata, safe to ignore.
        }
        this.manualOffset = 0;
        this.startTime = 0;
    }

    get currentTime() {
        if (!this.isPlaying) return 0;
        if (this.useNative) {
            const nativeTime = this.element.currentTime;
            if (!isFinite(nativeTime) || (nativeTime === 0 && this.element.readyState === 0)) {
                return this.manualOffset + (performance.now() - this.startTime) / 1000;
            }
            return nativeTime;
        }

        return this.manualOffset + (performance.now() - this.startTime) / 1000;
    }

    startManualClock(offsetSeconds = 0) {
        this.manualOffset = offsetSeconds;
        this.startTime = performance.now();
    }

    fallbackToManual(preserveProgress = false) {
        const offset = preserveProgress ? (this.element.currentTime || 0) : 0;
        if (this.useNative) {
            this.element.pause();
        }
        this.useNative = false;
        if (this.isPlaying) {
            this.startManualClock(offset);
        } else {
            this.manualOffset = offset;
            this.startTime = 0;
        }
    }
}

class ScoreManager {
    constructor() {
        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.hits = { 300: 0, 100: 0, 50: 0, 0: 0 };
        this.totalHits = 0;
        this.currentHealth = CONFIG.HP_MAX;
        
        this.dom = {
            score: document.getElementById('score-display'),
            accuracy: document.getElementById('accuracy-display'),
            combo: document.getElementById('combo-count'),
            health: document.getElementById('health-bar')
        };
    }

    reset() {
        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.hits = { 300: 0, 100: 0, 50: 0, 0: 0 };
        this.totalHits = 0;
        this.currentHealth = CONFIG.HP_MAX;
        this.updateUI();
    }

    addHit(score) {
        this.totalHits++;
        this.hits[score]++;
        
        if (score > 0) {
            this.combo++;
            if (this.combo > this.maxCombo) this.maxCombo = this.combo;
            
            // Score formula: Base + (Combo Multiplier)
            this.score += score + (score * this.combo / 25);
            this.currentHealth = Math.min(CONFIG.HP_MAX, this.currentHealth + CONFIG.HP_BONUS[score]);
            
            // Animate combo
            const comboEl = this.dom.combo.parentElement;
            comboEl.classList.remove('pulse');
            void comboEl.offsetWidth; // trigger reflow
            comboEl.style.animation = 'comboPulse 0.1s ease';
        } else {
            this.combo = 0;
            this.currentHealth = Math.max(0, this.currentHealth + CONFIG.HP_BONUS.MISS);
        }

        this.updateUI();
    }

    get accuracy() {
        if (this.totalHits === 0) return 100;
        const totalPossible = this.totalHits * 300;
        const actual = (this.hits[300] * 300) + (this.hits[100] * 100) + (this.hits[50] * 50);
        return (actual / totalPossible) * 100;
    }

    getGrade() {
        const acc = this.accuracy;
        if (acc === 100) return 'SS';
        if (acc > 95) return 'S';
        if (acc > 90) return 'A';
        if (acc > 80) return 'B';
        if (acc > 70) return 'C';
        return 'D';
    }

    updateUI() {
        this.dom.score.textContent = Math.floor(this.score).toString().padStart(6, '0');
        this.dom.accuracy.textContent = this.accuracy.toFixed(2) + '%';
        this.dom.combo.textContent = this.combo;
        this.dom.health.style.width = `${(this.currentHealth / CONFIG.HP_MAX) * 100}%`;
        
        // Health Bar color change
        if (this.currentHealth < 20) this.dom.health.style.background = '#ff0000';
        else this.dom.health.style.background = ''; // Revert to CSS gradient
    }
}

class Renderer {
    constructor() {
        this.container = document.getElementById('play-area');
    }

    reset() {
        this.container.innerHTML = '';
    }

    spawnObject(obj) {
        const el = document.createElement('div');
        el.className = 'hit-object';
        el.style.left = obj.x + 'px';
        el.style.top = obj.y + 'px';
        
        // Inner Circle
        const inner = document.createElement('div');
        inner.className = 'hit-circle';
        inner.innerHTML = `<span class="hit-circle-number">${obj.number}</span>`;
        
        // Approach Circle
        const approach = document.createElement('div');
        approach.className = 'approach-circle';
        
        el.appendChild(inner);
        el.appendChild(approach);
        
        // Event Listeners for Hit Logic
        el.addEventListener('mouseenter', () => obj.isHovered = true);
        el.addEventListener('mouseleave', () => obj.isHovered = false);
        
        // Touch/Click handler is managed by InputManager via Game class, 
        // but we track hover state here.
        
        this.container.appendChild(el);
        obj.element = el;
        obj.approachElement = approach;
    }

    updateObject(obj, currentTime) {
        if (!obj.element) return;
        
        // Calculate progress (0 to 1)
        // 0 = spawned (at time - AR)
        // 1 = hit time (at time)
        const startTime = obj.time - CONFIG.AR_MS;
        const progress = (currentTime - startTime) / CONFIG.AR_MS;
        
        if (progress >= 0 && progress <= 1) {
            // Scale approach circle
            // Starts at scale 2 (or css defined size) and shrinks to scale 1 (match hit circle)
            // Actually approach circle is defined as Ring Size (200px) and shrinks to Circle Size (100px)
            // So scale from 1 to 0.5? Or just map size.
            // CSS: approach-circle width is var(--ring-size) = 200px. hit-circle is 100px.
            // We want approach circle to shrink to 100px.
            // Scale 1 -> 0.5
            const scale = 1 - (0.5 * progress); 
            obj.approachElement.style.transform = `translate(-50%, -50%) scale(${scale})`;
            
            // Fade in
            if (currentTime < startTime + CONFIG.FADE_IN) {
                const alpha = (currentTime - startTime) / CONFIG.FADE_IN;
                obj.element.style.opacity = alpha;
        } else {
                obj.element.style.opacity = 1;
            }
        }
    }

    removeObject(obj) {
        if (obj.element) {
            obj.element.remove();
            obj.element = null;
        }
    }

    showHitResult(obj, score, delta = 0) {
        if (!obj.element) return; // Already removed
        
        // Create hit burst/text at location
        const rect = obj.element.getBoundingClientRect();
        const result = document.createElement('div');
        result.className = `hit-result result-${score === 0 ? 'miss' : score}`;
        result.textContent = score === 0 ? 'X' : score;
        result.style.left = rect.left + rect.width/2 + 'px';
        result.style.top = rect.top + rect.height/2 + 'px';
        
        document.getElementById('game-container').appendChild(result);
        
        // Remove object
        this.removeObject(obj);
        
        // Cleanup result text
        setTimeout(() => result.remove(), 500);

        // Add Hit Error Marker
        this.addHitErrorMarker(score, delta);
    }

    addHitErrorMarker(score, delta) {
        if (score === 0) return; // Misses don't show on bar usually
        
        const bar = document.getElementById('hit-markers');
        const marker = document.createElement('div');
        marker.className = 'hit-marker';
        
        // Map delta (-150ms to +150ms) to 0% - 100%
        // Center (0ms) is 50%
        const range = CONFIG.HIT_WINDOWS[50]; // 150ms
        const percent = 50 + (delta / range) * 50;
        
        marker.style.left = Math.max(0, Math.min(100, percent)) + '%';
        
        if (delta < 0) marker.classList.add('hit-early');
        else marker.classList.add('hit-late');
        
        bar.appendChild(marker);
        setTimeout(() => marker.remove(), 2000);
    }
}

class InputManager {
    constructor(game) {
        this.game = game;
        this.keys = ['z', 'x', 'Z', 'X'];
        
        document.addEventListener('keydown', (e) => {
            if (this.keys.includes(e.key) && !e.repeat) {
                this.game.attemptHit();
                // Add visual key press effect if we had a key overlay
            }
        });

        document.addEventListener('mousedown', (e) => {
            if (e.button === 0) { // Left click
                this.game.attemptHit();
        }
    });
}
}

// --- Initialization ---
window.addEventListener('load', () => {
    const game = new Game();
    window.game = game; // Debug access
});
