let currentNumber = 1;
const container = document.getElementById('game-container');
const homeScreen = document.getElementById('home-screen');
const startButton = document.getElementById('start-button');
const difficultyMenu = document.getElementById('difficulty-menu');
const loseScreen = document.getElementById('lose-screen');
const retryButton = document.getElementById('retry-button');
const homeButton = document.getElementById('home-button');
let activeCircles = new Map(); // Track multiple active circles
let totalScore = 0;
let gameStarted = false;

// Health system variables
let maxHealth = 150;
let currentHealth = 100;
let consecutiveMisses = {
    200: 0,  // Count of consecutive 200s
    100: 0,  // Count of consecutive 100s
    0: 0     // Count of consecutive 0s (misses)
};

// Advanced timing and pattern system variables
let spawnTimer = null;
let gameStartTime = 0;
let difficultyLevel = 1; // legacy: kept for UI/stats; disabled when songMode is active
let maxConcurrentCircles = 3; // Maximum circles on screen at once
let baseSpawnInterval = 2000; // legacy
let currentSpawnInterval = 2000; // legacy
let minSpawnInterval = 200; // legacy
let lastSpawnTime = 0;
let selectedStartLevel = 1; // legacy
let songMode = null; // { id, bpm, offsetMs, patternPlan }
let beatTimer = null;
let lastBeatTime = 0;
let songConcurrentCap = 3;
const circleContainerSize = 180; // matches .circle-container outer dims used for placement

function rectanglesOverlap(a, b) {
    return !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
}

function getExistingCircleRects() {
    const rects = [];
    activeCircles.forEach((data) => {
        if (data && data.container) {
            const left = parseInt(data.container.style.left || '0', 10);
            const top = parseInt(data.container.style.top || '0', 10);
            rects.push({ x: left, y: top, w: circleContainerSize, h: circleContainerSize });
        }
    });
    return rects;
}

function findNonOverlappingPosition(preferredX, preferredY, maxAttempts = 40) {
    const maxX = window.innerWidth - circleContainerSize;
    const maxY = window.innerHeight - circleContainerSize;
    const existing = getExistingCircleRects();
    let x = Math.max(0, Math.min(maxX, preferredX));
    let y = Math.max(0, Math.min(maxY, preferredY));
    let attempt = 0;
    const step = 24; // small nudge step to slide around

    function fits(px, py) {
        const candidate = { x: px, y: py, w: circleContainerSize, h: circleContainerSize };
        return !existing.some(r => rectanglesOverlap(candidate, r));
    }

    if (fits(x, y)) return { x, y };

    while (attempt < maxAttempts) {
        // try nudges in a spiral-like pattern
        const dx = ((attempt % 4) === 0 ? step : (attempt % 4) === 2 ? -step : 0) * Math.ceil((attempt + 1) / 4);
        const dy = ((attempt % 4) === 1 ? step : (attempt % 4) === 3 ? -step : 0) * Math.ceil((attempt + 1) / 4);
        const nx = Math.max(0, Math.min(maxX, x + dx));
        const ny = Math.max(0, Math.min(maxY, y + dy));
        if (fits(nx, ny)) return { x: nx, y: ny };
        // random fallback tries occasionally
        if (attempt % 6 === 5) {
            const rx = Math.floor(Math.random() * maxX);
            const ry = Math.floor(Math.random() * maxY);
            if (fits(rx, ry)) return { x: rx, y: ry };
        }
        attempt++;
    }

    // As a last resort, return clamped preferred even if overlapping avoided failed
    return { x, y };
}

// Performance tracking variables
let playerPerformance = {
    accuracy: 100, // Rolling average accuracy percentage
    recentScores: [], // Last 10 scores for performance calculation
    avgReactionTime: 1000, // Average reaction time in ms
    perfectStreak: 0, // Current streak of perfect hits
    totalHits: 0,
    perfectHits: 0
};

// Pattern system variables
let currentPattern = null;
let patternProgress = 0;
let patternTimer = null;
let nextPatternTime = 0;
let patternCooldown = 10000; // 10 seconds between patterns

// Available spawn patterns
const spawnPatterns = {
    HORIZONTAL_LINE: 'horizontal_line',
    VERTICAL_LINE: 'vertical_line',
    DIAGONAL_LINE: 'diagonal_line',
    CIRCLE_FORMATION: 'circle_formation',
    SPIRAL: 'spiral',
    CROSS: 'cross',
    WAVE: 'wave',
    BURST: 'burst'
};

// Audio system variables
let gameAudio = null;
let audioOffset = 0; // Milliseconds to offset audio start for sync

function createCircle() {
    const circleId = currentNumber;
    
    // Create container for the circle and outer ring
    const circleContainer = document.createElement('div');
    circleContainer.className = 'circle-container';
    circleContainer.dataset.circleId = circleId;
    
    // Set non-overlapping random position
    const maxX = window.innerWidth - circleContainerSize;
    const maxY = window.innerHeight - circleContainerSize;
    const randX = Math.floor(Math.random() * maxX);
    const randY = Math.floor(Math.random() * maxY);
    const pos = findNonOverlappingPosition(randX, randY);
    circleContainer.style.left = pos.x + 'px';
    circleContainer.style.top = pos.y + 'px';
    
    // Create the main circle
    const circle = document.createElement('button');
    circle.className = 'kreis';
    
    // Center the inner circle within the container
    circle.style.left = '48px'; // Fine-tuned from 45px
    circle.style.top = '48px';  // Fine-tuned from 45px
    
    // Add number
    const number = document.createElement('p');
    number.textContent = circleId;
    circle.appendChild(number);
    
    // Create the outer circle
    const outerCircle = document.createElement('div');
    outerCircle.className = 'outer-circle';
    
    // Add both circles to container
    circleContainer.appendChild(outerCircle);
    circleContainer.appendChild(circle);
    
    let isClicked = false;
    let animationStartTime = 0;
    
    // Add click handler
    circle.addEventListener('click', function() {
        if (!isClicked && activeCircles.has(circleId)) {
            isClicked = true;
            
            // Clear this circle's timeout
            if (activeCircles.get(circleId).timeout) {
                clearTimeout(activeCircles.get(circleId).timeout);
            }
            
            // Calculate timing score
            const currentTime = Date.now();
            const timingAccuracy = Math.abs(currentTime - (animationStartTime + 1330)); // 1330ms = animation duration
            
            let score = 0;
            let scoreClass = '';
            
            if (timingAccuracy <= 50) { // Perfect timing (±50ms)
                score = 300;
                scoreClass = 'score-300';
            } else if (timingAccuracy <= 100) { // Good timing (±100ms)
                score = 200;
                scoreClass = 'score-200';
            } else if (timingAccuracy <= 150) { // OK timing (±150ms)
                score = 100;
                scoreClass = 'score-100';
            } else { // Miss
                score = 0;
                scoreClass = 'score-0';
            }
            
            totalScore += score;
            showScorePopup(score, scoreClass, circleContainer);
            updateScoreDisplay();
            updatePlayerPerformance(score, timingAccuracy);
            processHealthChange(score);
            
            // Remove circle from tracking and DOM
            activeCircles.delete(circleId);
            container.removeChild(circleContainer);
        }
    });
    
    container.appendChild(circleContainer);
    
    // Start the animation immediately
    setTimeout(() => {
        outerCircle.classList.add('shrink');
        animationStartTime = Date.now(); // Record when animation starts
    }, 50);
    
    // Set timeout for when outer circle reaches inner circle (1.33 seconds) + 1 second grace period
    const circleTimeout = setTimeout(() => {
        if (!isClicked && activeCircles.has(circleId)) {
            // Miss - show 0 points
            showScorePopup(0, 'score-0', circleContainer);
            updateScoreDisplay();
            updatePlayerPerformance(0, 2000); // 2000ms = max miss timing
            processHealthChange(0);
            
            // Remove circle from tracking and DOM
            activeCircles.delete(circleId);
            container.removeChild(circleContainer);
        }
    }, 2330); // 1.33 seconds animation + 1 second grace period
    
    // Track this circle
    activeCircles.set(circleId, {
        container: circleContainer,
        timeout: circleTimeout,
        startTime: Date.now()
    });
    
    currentNumber++;
}

function showScorePopup(score, scoreClass, circleContainer) {
    const popup = document.createElement('div');
    popup.className = `score-popup ${scoreClass}`;
    popup.textContent = score;
    
    // Position popup at circle location
    const rect = circleContainer.getBoundingClientRect();
    popup.style.left = (rect.left + rect.width / 2 - 20) + 'px';
    popup.style.top = (rect.top + rect.height / 2 - 20) + 'px';
    
    document.body.appendChild(popup);
    
    // Remove popup after animation
    setTimeout(() => {
        document.body.removeChild(popup);
    }, 1000);
}

function updateScoreDisplay() {
    let scoreDisplay = document.getElementById('score-display');
    if (!scoreDisplay) {
        scoreDisplay = document.createElement('div');
        scoreDisplay.id = 'score-display';
        document.body.appendChild(scoreDisplay);
    }
    scoreDisplay.textContent = `Score: ${totalScore}`;
}

function updateHealthBar() {
    const healthBar = document.getElementById('health-bar');
    const healthPercentage = (currentHealth / maxHealth) * 100;
    healthBar.style.width = healthPercentage + '%';
}

function processHealthChange(score) {
    if (score === 300) {
        // Perfect hit - restore health more and reset all consecutive counters
        currentHealth = Math.min(maxHealth, currentHealth + 12);
        consecutiveMisses[200] = 0;
        consecutiveMisses[100] = 0;
        consecutiveMisses[0] = 0;
    } else if (score === 200) {
        // Good hit - count consecutive and reduce health
        consecutiveMisses[200]++;
        consecutiveMisses[100] = 0;
        consecutiveMisses[0] = 0;
        currentHealth -= 3;
        
        // Check if lost (6 consecutive 200s)
        if (consecutiveMisses[200] >= 6) {
            gameOver();
            return;
        }
    } else if (score === 100) {
        // OK hit - count consecutive and reduce health more
        consecutiveMisses[100]++;
        consecutiveMisses[200] = 0;
        consecutiveMisses[0] = 0;
        currentHealth -= 6;
        
        // Check if lost (4 consecutive 100s)
        if (consecutiveMisses[100] >= 4) {
            gameOver();
            return;
        }
    } else if (score === 0) {
        // Miss - count consecutive and reduce health significantly
        consecutiveMisses[0]++;
        consecutiveMisses[200] = 0;
        consecutiveMisses[100] = 0;
        currentHealth -= 12;
        
        // Check if lost (3 consecutive 0s)
        if (consecutiveMisses[0] >= 3) {
            gameOver();
            return;
        }
    }
    
    // Ensure health doesn't go below 0
    currentHealth = Math.max(0, currentHealth);
    
    // Update health bar
    updateHealthBar();
    
    // Check if health reached 0
    if (currentHealth <= 0) {
        gameOver();
    }
}

function updatePlayerPerformance(score, timingAccuracy) {
    playerPerformance.totalHits++;
    
    // Track recent scores for rolling average
    playerPerformance.recentScores.push(score);
    if (playerPerformance.recentScores.length > 10) {
        playerPerformance.recentScores.shift();
    }
    
    // Calculate accuracy percentage
    const recentAvg = playerPerformance.recentScores.reduce((a, b) => a + b, 0) / playerPerformance.recentScores.length;
    playerPerformance.accuracy = (recentAvg / 300) * 100; // 300 is max score
    
    // Track perfect hits and streaks
    if (score === 300) {
        playerPerformance.perfectHits++;
        playerPerformance.perfectStreak++;
    } else {
        playerPerformance.perfectStreak = 0;
    }
    
    // Update average reaction time
    playerPerformance.avgReactionTime = (playerPerformance.avgReactionTime * 0.9) + (timingAccuracy * 0.1);
}

function gameOver() {
    // Show lose screen overlay with actions and stats
    if (loseScreen) {
        const loseLevelEl = document.getElementById('lose-level');
        const loseScoreEl = document.getElementById('lose-score');
        if (loseLevelEl) loseLevelEl.textContent = songMode ? songMode.id : String(difficultyLevel);
        if (loseScoreEl) loseScoreEl.textContent = String(totalScore);
        loseScreen.classList.remove('hidden');
    }
    // Stop music on loss
    stopAudio();
    gameStarted = false;
}

function calculateDynamicDifficulty() {
    const currentTime = Date.now();
    const gameElapsedTime = (currentTime - gameStartTime) / 1000; // Convert to seconds
    
    // Base difficulty increases every 4 seconds, but now it's infinite
    let baseDifficulty = Math.floor(gameElapsedTime / 4) + 1;
    
    // Performance modifier: good players get harder difficulty faster
    let performanceMultiplier = 1.0;
    if (playerPerformance.accuracy > 80) {
        performanceMultiplier = 1.3; // 30% faster progression for good players
    } else if (playerPerformance.accuracy > 60) {
        performanceMultiplier = 1.1; // 10% faster for decent players
    } else if (playerPerformance.accuracy < 40) {
        performanceMultiplier = 0.8; // 20% slower for struggling players
    }
    
    // Perfect streak bonus: consecutive perfect hits increase difficulty faster
    const streakBonus = Math.min(2.0, 1 + (playerPerformance.perfectStreak * 0.1));
    
    // Calculate final difficulty level (now infinite)
    difficultyLevel = Math.floor(baseDifficulty * performanceMultiplier * streakBonus);
    
    // Dynamic spawn interval calculation (gets progressively harder)
    const difficultyFactor = Math.pow(0.92, difficultyLevel - 1); // 8% reduction per level
    currentSpawnInterval = Math.max(minSpawnInterval, baseSpawnInterval * difficultyFactor);
    
    // Dynamic max concurrent circles (scales with difficulty)
    maxConcurrentCircles = Math.min(12, 3 + Math.floor(difficultyLevel / 2));
    
    return {
        level: difficultyLevel,
        spawnInterval: currentSpawnInterval,
        maxCircles: maxConcurrentCircles,
        accuracy: Math.round(playerPerformance.accuracy),
        perfectStreak: playerPerformance.perfectStreak
    };
}

function calculateDifficulty() {
    if (songMode) {
        // In song mode, expose static info with disabled progression
        return {
            level: 1,
            spawnInterval: currentSpawnInterval,
            maxCircles: maxConcurrentCircles,
            accuracy: Math.round(playerPerformance.accuracy),
            perfectStreak: playerPerformance.perfectStreak
        };
    }
    return calculateDynamicDifficulty();
}

function getPatternPosition(patternType, index, totalCircles) {
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    const maxX = window.innerWidth - 180;
    const maxY = window.innerHeight - 180;
    
    switch (patternType) {
        case spawnPatterns.HORIZONTAL_LINE:
            const lineY = Math.random() * (maxY - 200) + 100; // More centered positioning
            const lineSpacing = Math.min(200, (maxX - 200) / Math.max(1, totalCircles - 1)); // Closer spacing
            const startX = (maxX - (lineSpacing * (totalCircles - 1))) / 2; // Center the line
            return {
                x: startX + (index * lineSpacing),
                y: lineY
            };
            
        case spawnPatterns.VERTICAL_LINE:
            const lineX = Math.random() * (maxX - 200) + 100; // More centered positioning
            const vertSpacing = Math.min(200, (maxY - 200) / Math.max(1, totalCircles - 1)); // Closer spacing
            const startY = (maxY - (vertSpacing * (totalCircles - 1))) / 2; // Center the line
            return {
                x: lineX,
                y: startY + (index * vertSpacing)
            };
            
        case spawnPatterns.DIAGONAL_LINE:
            const diagSpacing = Math.min(150, Math.min(maxX, maxY) / Math.max(1, totalCircles + 1)); // Closer spacing
            const diagStartX = (maxX - (diagSpacing * totalCircles)) / 2;
            const diagStartY = (maxY - (diagSpacing * totalCircles)) / 2;
            return {
                x: diagStartX + (index * diagSpacing),
                y: diagStartY + (index * diagSpacing)
            };
            
        case spawnPatterns.CIRCLE_FORMATION:
            const radius = Math.min(150, Math.min(centerX, centerY) - 100); // Smaller radius
            const angle = (index / totalCircles) * 2 * Math.PI;
            return {
                x: centerX + Math.cos(angle) * radius - 90,
                y: centerY + Math.sin(angle) * radius - 90
            };
            
        case spawnPatterns.SPIRAL:
            const spiralRadius = (index / totalCircles) * Math.min(120, Math.min(centerX, centerY) - 100); // Tighter spiral
            const spiralAngle = index * 1.2; // Tighter spiral angle
            return {
                x: centerX + Math.cos(spiralAngle) * spiralRadius - 90,
                y: centerY + Math.sin(spiralAngle) * spiralRadius - 90
            };
            
        case spawnPatterns.CROSS:
            if (index < totalCircles / 2) {
                // Horizontal line of cross
                const crossSpacing = Math.min(150, (maxX - 200) / Math.max(1, (totalCircles / 2) - 1));
                const crossStartX = (maxX - (crossSpacing * ((totalCircles / 2) - 1))) / 2;
                return {
                    x: crossStartX + (index * crossSpacing),
                    y: centerY - 90
                };
            } else {
                // Vertical line of cross
                const vertIndex = index - Math.floor(totalCircles / 2);
                const crossVertSpacing = Math.min(150, (maxY - 200) / Math.max(1, Math.ceil(totalCircles / 2) - 1));
                const crossStartY = (maxY - (crossVertSpacing * (Math.ceil(totalCircles / 2) - 1))) / 2;
                return {
                    x: centerX - 90,
                    y: crossStartY + (vertIndex * crossVertSpacing)
                };
            }
            
        case spawnPatterns.WAVE:
            const waveSpacing = Math.min(180, (maxX - 200) / Math.max(1, totalCircles - 1)); // Closer wave spacing
            const waveStartX = (maxX - (waveSpacing * (totalCircles - 1))) / 2;
            const waveX = waveStartX + (index * waveSpacing);
            const waveY = centerY + Math.sin((index / (totalCircles - 1)) * 2 * Math.PI) * 80 - 90; // Smaller wave amplitude
            return {
                x: waveX,
                y: Math.max(50, Math.min(maxY - 50, waveY))
            };
            
        case spawnPatterns.BURST:
            const burstRadius = 80 + (index * 40); // Closer burst pattern
            const burstAngle = (index / totalCircles) * 2 * Math.PI; // More organized burst
            return {
                x: Math.max(50, Math.min(maxX - 50, centerX + Math.cos(burstAngle) * burstRadius - 90)),
                y: Math.max(50, Math.min(maxY - 50, centerY + Math.sin(burstAngle) * burstRadius - 90))
            };
            
        default:
            return {
                x: Math.random() * maxX,
                y: Math.random() * maxY
            };
    }
}

function createPatternCircle(x, y, delay = 0) {
    setTimeout(() => {
        const circleId = currentNumber;
        
        // Create container for the circle and outer ring
        const circleContainer = document.createElement('div');
        circleContainer.className = 'circle-container';
        circleContainer.dataset.circleId = circleId;
        
        // Set specific position, nudged to avoid overlap
        const pos = findNonOverlappingPosition(x, y);
        circleContainer.style.left = pos.x + 'px';
        circleContainer.style.top = pos.y + 'px';
        
        // Create the main circle
        const circle = document.createElement('button');
        circle.className = 'kreis';
        
        // Center the inner circle within the container
        circle.style.left = '48px';
        circle.style.top = '48px';
        
        // Add number
        const number = document.createElement('p');
        number.textContent = circleId;
        circle.appendChild(number);
        
        // Create the outer circle
        const outerCircle = document.createElement('div');
        outerCircle.className = 'outer-circle';
        
        // Add both circles to container
        circleContainer.appendChild(outerCircle);
        circleContainer.appendChild(circle);
        
        let isClicked = false;
        let animationStartTime = 0;
        
        // Add click handler (same as original)
        circle.addEventListener('click', function() {
            if (!isClicked && activeCircles.has(circleId)) {
                isClicked = true;
                
                if (activeCircles.get(circleId).timeout) {
                    clearTimeout(activeCircles.get(circleId).timeout);
                }
                
                const currentTime = Date.now();
                const timingAccuracy = Math.abs(currentTime - (animationStartTime + 1330));
                
                let score = 0;
                let scoreClass = '';
                
                if (timingAccuracy <= 50) {
                    score = 300;
                    scoreClass = 'score-300';
                } else if (timingAccuracy <= 100) {
                    score = 200;
                    scoreClass = 'score-200';
                } else if (timingAccuracy <= 150) {
                    score = 100;
                    scoreClass = 'score-100';
                } else {
                    score = 0;
                    scoreClass = 'score-0';
                }
                
                totalScore += score;
                showScorePopup(score, scoreClass, circleContainer);
                updateScoreDisplay();
                updatePlayerPerformance(score, timingAccuracy);
                processHealthChange(score);
                
                activeCircles.delete(circleId);
                container.removeChild(circleContainer);
            }
        });
        
        container.appendChild(circleContainer);
        
        // Start the animation immediately
        setTimeout(() => {
            outerCircle.classList.add('shrink');
            animationStartTime = Date.now();
        }, 50);
        
        // Set timeout for miss
        const circleTimeout = setTimeout(() => {
            if (!isClicked && activeCircles.has(circleId)) {
                showScorePopup(0, 'score-0', circleContainer);
                updateScoreDisplay();
                updatePlayerPerformance(0, 2000);
                processHealthChange(0);
                
                activeCircles.delete(circleId);
                container.removeChild(circleContainer);
            }
        }, 2330);
        
        // Track this circle
        activeCircles.set(circleId, {
            container: circleContainer,
            timeout: circleTimeout,
            startTime: Date.now()
        });
        
        currentNumber++;
    }, delay);
}

function createConnectionLine(startPos, endPos, delay = 0) {
    setTimeout(() => {
        const line = document.createElement('div');
        line.className = 'connection-line';
        
        // Calculate line position and angle
        const deltaX = endPos.x - startPos.x;
        const deltaY = endPos.y - startPos.y;
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        const angle = Math.atan2(deltaY, deltaX) * (180 / Math.PI);
        
        // Position line at the center of the start circle
        line.style.position = 'absolute';
        line.style.left = (startPos.x + 90) + 'px'; // 90 is half of circle container width
        line.style.top = (startPos.y + 90) + 'px';  // 90 is half of circle container height
        line.style.width = distance + 'px';
        line.style.height = '2px';
        line.style.backgroundColor = 'rgba(255, 255, 255, 0.3)';
        line.style.transformOrigin = '0 50%';
        line.style.transform = `rotate(${angle}deg)`;
        line.style.zIndex = '1';
        line.style.pointerEvents = 'none';
        line.style.borderRadius = '1px';
        
        container.appendChild(line);
        
        // Store line reference for cleanup
        if (!window.patternLines) {
            window.patternLines = [];
        }
        window.patternLines.push(line);
        
        // Auto-remove line after pattern duration
        setTimeout(() => {
            if (line.parentNode) {
                container.removeChild(line);
                const index = window.patternLines.indexOf(line);
                if (index > -1) {
                    window.patternLines.splice(index, 1);
                }
            }
        }, 5000); // Remove after 5 seconds
    }, delay);
}

function executePattern(patternType) {
    const patternSizes = {
        [spawnPatterns.HORIZONTAL_LINE]: 3,
        [spawnPatterns.VERTICAL_LINE]: 3,
        [spawnPatterns.DIAGONAL_LINE]: 3,
        [spawnPatterns.CIRCLE_FORMATION]: 4,
        [spawnPatterns.SPIRAL]: 5,
        [spawnPatterns.CROSS]: 4,
        [spawnPatterns.WAVE]: 4,
        [spawnPatterns.BURST]: 3
    };
    
    const patternSize = patternSizes[patternType] || 3;
    const spawnDelay = 350; // ms between each circle in pattern - increased for player reaction time
    
    console.log(`Executing pattern: ${patternType} with ${patternSize} circles`);
    
    // Calculate all positions first
    const positions = [];
    for (let i = 0; i < patternSize; i++) {
        positions.push(getPatternPosition(patternType, i, patternSize));
    }
    
    // Create circles
    for (let i = 0; i < patternSize; i++) {
        createPatternCircle(positions[i].x, positions[i].y, i * spawnDelay);
        
        // Create connection line to next circle (except for the last one)
        if (i < patternSize - 1) {
            createConnectionLine(positions[i], positions[i + 1], i * spawnDelay + 50);
        }
    }
    
    return patternSize * spawnDelay + 1000; // Return total pattern duration
}

function shouldTriggerPattern() {
    const currentTime = Date.now();
    
    // Check cooldown
    if (currentTime < nextPatternTime) {
        return false;
    }
    
    // Higher level = more frequent patterns
    const patternChance = Math.min(0.3, difficultyLevel * 0.02); // 2% chance per level, max 30%
    
    // Bonus chance for good performance
    if (playerPerformance.perfectStreak >= 5) {
        return Math.random() < patternChance + 0.2; // +20% chance for streak
    }
    
    return Math.random() < patternChance;
}

function triggerRandomPattern() {
    const patterns = Object.values(spawnPatterns);
    const randomPattern = patterns[Math.floor(Math.random() * patterns.length)];
    
    const patternDuration = executePattern(randomPattern);
    
    // Set cooldown based on difficulty (harder = more frequent patterns)
    const cooldown = Math.max(5000, patternCooldown - (difficultyLevel * 200));
    nextPatternTime = Date.now() + patternDuration + cooldown;
    
    return patternDuration;
}

function shouldSpawnCircle() {
    const currentTime = Date.now();
    
    // Check if enough time has passed since last spawn
    if (currentTime - lastSpawnTime < currentSpawnInterval) {
        return false;
    }
    
    // Check if we have too many circles on screen
    if (activeCircles.size >= maxConcurrentCircles) {
        return false;
    }
    
    return true;
}

function scheduleNextCircle() {
    if (!gameStarted) return;
    
    const difficulty = calculateDifficulty();
    
    // Clear any existing timer
    if (spawnTimer) {
        clearTimeout(spawnTimer);
    }
    
    // Check if we should trigger a pattern
    if (!songMode && shouldTriggerPattern()) {
        const patternDuration = triggerRandomPattern();
        
        // Schedule next normal spawning after pattern completes
        setTimeout(() => {
            scheduleNextCircle();
        }, patternDuration);
        return;
    }
    
    // Calculate next spawn time with some randomness to make it feel more natural
    const baseInterval = difficulty.spawnInterval;
    const randomVariation = baseInterval * 0.3; // ±30% variation
    const actualInterval = baseInterval + (Math.random() - 0.5) * randomVariation;
    
    spawnTimer = setTimeout(() => {
        if (shouldSpawnCircle()) {
            createCircle();
            lastSpawnTime = Date.now();
        }
        
        // Schedule the next check sooner if we didn't spawn
        const nextCheckInterval = shouldSpawnCircle() ? actualInterval : Math.min(500, actualInterval / 2);
        
        setTimeout(() => {
            scheduleNextCircle();
        }, nextCheckInterval);
    }, Math.max(200, actualInterval)); // Ensure minimum 200ms between checks
}

function adjustDifficultyDisplay() {
    // Update difficulty display for player feedback
    let difficultyDisplay = document.getElementById('difficulty-display');
    if (!difficultyDisplay) {
        difficultyDisplay = document.createElement('div');
        difficultyDisplay.id = 'difficulty-display';
        difficultyDisplay.style.position = 'fixed';
        difficultyDisplay.style.top = '50px';
        difficultyDisplay.style.right = '20px';
        difficultyDisplay.style.color = 'white';
        difficultyDisplay.style.fontSize = '14px';
        difficultyDisplay.style.zIndex = '1000';
        difficultyDisplay.style.backgroundColor = 'rgba(0,0,0,0.7)';
        difficultyDisplay.style.padding = '10px';
        difficultyDisplay.style.borderRadius = '5px';
        difficultyDisplay.style.fontFamily = 'monospace';
        document.body.appendChild(difficultyDisplay);
    }
    
    const currentDifficulty = calculateDifficulty();
    difficultyDisplay.innerHTML = `
        <div>Level: ${currentDifficulty.level}</div>
        <div>Spawn: ${Math.round(currentDifficulty.spawnInterval)}ms</div>
        <div>Max Circles: ${currentDifficulty.maxCircles}</div>
        <div>Accuracy: ${currentDifficulty.accuracy}%</div>
        <div>Perfect Streak: ${currentDifficulty.perfectStreak}</div>
    `;
}

function loadSong(songPath, offset = 0) {
    gameAudio = document.getElementById('game-audio');
    if (!gameAudio) return;
    // Use direct src to avoid MIME/source issues
    gameAudio.src = songPath;
    gameAudio.muted = false;
    gameAudio.volume = 1.0;
    try { gameAudio.load(); } catch (e) { console.warn('Audio load error', e); }
    audioOffset = offset;
    console.log(`Song loaded: ${songPath}, Offset: ${offset}ms`);
}

function playAudio() {
    if (gameAudio) {
        // Add offset delay before starting audio
        setTimeout(() => {
            gameAudio.currentTime = 0;
            gameAudio.play().catch(e => {
                console.log('Audio play failed:', e);
                console.log('Note: Some browsers require user interaction before playing audio');
            });
        }, audioOffset);
    }
}

function stopAudio() {
    if (gameAudio) {
        gameAudio.pause();
        gameAudio.currentTime = 0;
    }
}

function setAudioVolume(volume) {
    if (gameAudio) {
        gameAudio.volume = Math.max(0, Math.min(1, volume)); // Clamp between 0 and 1
    }
}


function startGame(startLevel = 1) {
    homeScreen.classList.add('hidden');
    container.classList.remove('hidden');
    gameStarted = true;
    
    // Reset health system
    currentHealth = maxHealth;
    consecutiveMisses[200] = 0;
    consecutiveMisses[100] = 0;
    consecutiveMisses[0] = 0;
    updateHealthBar();
    
    // Reset new timing and performance systems
    selectedStartLevel = startLevel;
    // Offset start time so base difficulty begins at chosen level
    // baseDifficulty = floor((now - gameStartTime)/4000) + 1 → set to startLevel
    gameStartTime = Date.now() - Math.max(0, (startLevel - 1)) * 4000;
    lastSpawnTime = 0;
    difficultyLevel = startLevel;
    currentSpawnInterval = baseSpawnInterval;
    activeCircles.clear();
    
    // Reset performance tracking
    playerPerformance = {
        accuracy: 100,
        recentScores: [],
        avgReactionTime: 1000,
        perfectStreak: 0,
        totalHits: 0,
        perfectHits: 0
    };
    
    // Reset pattern system
    currentPattern = null;
    patternProgress = 0;
    nextPatternTime = Date.now() + 5000; // First pattern after 5 seconds
    
    // Start audio playback
    playAudio();
    
    // Create first circle immediately
    createCircle();
    lastSpawnTime = Date.now();
    
    // Start spawning: legacy dynamic if not in song mode
    if (!songMode) {
        scheduleNextCircle();
    }
    updateScoreDisplay();
    adjustDifficultyDisplay();
    
    // Update difficulty display every 1 second for more responsive feedback
    const difficultyUpdateInterval = setInterval(() => {
        if (gameStarted) {
            adjustDifficultyDisplay();
        } else {
            clearInterval(difficultyUpdateInterval);
        }
    }, 1000);
}

function returnToHomeScreen() {
    // Stop audio
    stopAudio();
    
    // Clear the new spawn timer
    if (spawnTimer) {
        clearTimeout(spawnTimer);
        spawnTimer = null;
    }
    
    // Clear pattern timer if active
    if (patternTimer) {
        clearTimeout(patternTimer);
        patternTimer = null;
    }
    
    // Clear all active circle timeouts
    activeCircles.forEach((circleData, circleId) => {
        if (circleData.timeout) {
            clearTimeout(circleData.timeout);
        }
    });
    activeCircles.clear();
    
    // Clear the game container (but keep health bar)
    const circles = container.querySelectorAll('.circle-container');
    circles.forEach(circle => circle.remove());
    
    // Clear connection lines
    if (window.patternLines) {
        window.patternLines.forEach(line => {
            if (line.parentNode) {
                container.removeChild(line);
            }
        });
        window.patternLines = [];
    }
    
    // Hide score display
    const scoreDisplay = document.getElementById('score-display');
    if (scoreDisplay) {
        scoreDisplay.remove();
    }
    
    // Hide difficulty display
    const difficultyDisplay = document.getElementById('difficulty-display');
    if (difficultyDisplay) {
        difficultyDisplay.remove();
    }
    
    // Reset game state
    currentNumber = 1;
    totalScore = 0;
    gameStarted = false;
    currentHealth = maxHealth;
    consecutiveMisses[200] = 0;
    consecutiveMisses[100] = 0;
    consecutiveMisses[0] = 0;
    difficultyLevel = 1;
    currentSpawnInterval = baseSpawnInterval;
    lastSpawnTime = 0;
    gameStartTime = 0;
    
    // Reset performance tracking
    playerPerformance = {
        accuracy: 100,
        recentScores: [],
        avgReactionTime: 1000,
        perfectStreak: 0,
        totalHits: 0,
        perfectHits: 0
    };
    
    // Reset pattern system
    currentPattern = null;
    patternProgress = 0;
    nextPatternTime = 0;
    
    // Show home screen and hide game container
    container.classList.add('hidden');
    homeScreen.classList.remove('hidden');
    // Reset home UI states
    if (difficultyMenu) difficultyMenu.classList.add('hidden');
    if (startButton) {
        startButton.classList.remove('start-fadeout');
        startButton.classList.remove('no-pulse');
        startButton.style.opacity = '';
        startButton.style.transform = '';
        startButton.style.filter = '';
        startButtonLocked = false;
    }
    if (loseScreen) loseScreen.classList.add('hidden');
    // Reset difficulty selection UI state
    if (difficultyMenu) {
        Array.from(difficultyMenu.querySelectorAll('.song-item.selected')).forEach(btn => btn.classList.remove('selected'));
        pendingSelectedOption = null;
    }
    // Stop song mode beat timer and clear song mode
    if (beatTimer) { clearInterval(beatTimer); beatTimer = null; }
    songMode = null;
}

// Event listener for Escape key and 'a' key click
document.addEventListener('keydown', function(event) {
    if (event.key === 'Escape') {
        if (gameStarted) {
            returnToHomeScreen();
        } else if (difficultyMenu && !difficultyMenu.classList.contains('hidden')) {
            // Close the song selection menu
            difficultyMenu.classList.add('hidden');
            startButtonLocked = false;
            if (pendingSelectedOption) {
                pendingSelectedOption.classList.remove('selected');
                pendingSelectedOption = null;
            }
        }
    }
    
    // Handle 'a' key as click button
    if ((event.key === 'a' || event.key === 'A') && gameStarted && activeCircles.size > 0) {
        // Get the first (oldest) active circle
        const firstCircleId = activeCircles.keys().next().value;
        const circleData = activeCircles.get(firstCircleId);
        
        if (circleData && circleData.container) {
            // Find the clickable circle element within the container
            const circleElement = circleData.container.querySelector('.kreis');
            if (circleElement) {
                // Trigger a click event on the circle
                circleElement.click();
            }
        }
    }
});

// Close menu when clicking on the background preview area (not on the song list panel)
if (difficultyMenu) {
    const previewBg = document.getElementById('song-preview-bg');
    if (previewBg) {
        previewBg.addEventListener('click', function() {
            difficultyMenu.classList.add('hidden');
            startButtonLocked = false;
            if (pendingSelectedOption) {
                pendingSelectedOption.classList.remove('selected');
                pendingSelectedOption = null;
            }
        });
    }
}

// Replace direct start with slide-in menu animation
let startButtonLocked = false;
startButton.addEventListener('click', () => {
    if (startButtonLocked) return;
    startButtonLocked = true;
    startButton.classList.add('no-pulse');
    // Just show the menu - CSS will handle the transitions
    if (difficultyMenu) {
        difficultyMenu.classList.remove('hidden');
        // Set initial background to first song (classic mode)
        const previewBg = document.getElementById('song-preview-bg');
        if (previewBg) {
            previewBg.style.backgroundImage = "url('blackclover.png')";
        }
    }
});

// Song selection handlers (two-click: select, then confirm)
let pendingSelectedOption = null;
const songCatalog = {
    classic: { 
        id: 'classic', 
        name: 'Classic Mode', 
        artist: 'Dynamic Difficulty',
        file: null, 
        bpm: 120, 
        offsetMs: 0, 
        patternPlan: 'classic',
        background: 'blackclover.png'
    },
    demon_slayer: { 
        id: 'demon_slayer', 
        name: 'Gurenge', 
        artist: 'LiSA',
        file: 'DemonSlayer.mp3', 
        bpm: 133, 
        offsetMs: 0, 
        patternPlan: 'anime',
        background: 'gurenge.png'
    }
};

if (difficultyMenu) {
    difficultyMenu.addEventListener('click', (e) => {
        // Find the closest song-item button (handles clicks on child elements)
        const target = e.target.closest('.song-item');
        if (target && target.classList.contains('song-item')) {
            const songId = target.getAttribute('data-song-id');
            
            // Update background preview
            const previewBg = document.getElementById('song-preview-bg');
            if (previewBg && songCatalog[songId]) {
                previewBg.style.backgroundImage = `url('${songCatalog[songId].background}')`;
            }
            
            // If already selected, second click starts the game with this song
            if (pendingSelectedOption === target) {
                startSongMode(songId);
                pendingSelectedOption.classList.remove('selected');
                pendingSelectedOption = null;
                difficultyMenu.classList.add('hidden');
                return;
            }

            // First click: select this, deselect others
            Array.from(difficultyMenu.querySelectorAll('.song-item.selected')).forEach(btn => btn.classList.remove('selected'));
            target.classList.add('selected');
            pendingSelectedOption = target;
        }
    });
    
    // Also update background on hover for preview
    difficultyMenu.addEventListener('mouseover', (e) => {
        const target = e.target.closest('.song-item');
        if (target && target.classList.contains('song-item')) {
            const songId = target.getAttribute('data-song-id');
            const previewBg = document.getElementById('song-preview-bg');
            if (previewBg && songCatalog[songId]) {
                previewBg.style.backgroundImage = `url('${songCatalog[songId].background}')`;
            }
        }
    });
}

function startSongMode(songId) {
    const meta = songCatalog[songId] || songCatalog.classic;
    songMode = meta;
    // beginner density defaults
    songConcurrentCap = 2;
    maxConcurrentCircles = 2;
    if (meta.file) {
        loadSong(meta.file, meta.offsetMs);
    } else {
        stopAudio();
    }
    startGame(1); // start with neutral level; song mode drives patterns
    startBeatScheduler();
}

function startBeatScheduler() {
    if (!songMode) return;
    // Clear legacy spawn timer in song mode
    if (spawnTimer) { clearTimeout(spawnTimer); spawnTimer = null; }
    // For beginner: trigger roughly every 2 beats
    const beatMs = Math.max(250, Math.round((60000 / (songMode.bpm || 120)) * 2));
    lastBeatTime = Date.now();
    if (beatTimer) clearInterval(beatTimer);
    beatTimer = setInterval(() => {
        if (!gameStarted) { clearInterval(beatTimer); beatTimer = null; return; }
        executeSongPatternTick();
    }, beatMs);
}

function executeSongPatternTick() {
    if (!songMode) return;
    // Keep density low
    if (activeCircles.size >= songConcurrentCap) return;
    // Very simple mapping by plan; can be expanded per-song with arrays/timelines
    switch (songMode.patternPlan) {
        case 'dance':
            // Single circle or short line
            if (Math.random() < 0.5) createCircle(); else executePattern(spawnPatterns.HORIZONTAL_LINE);
            break;
        case 'electro':
            // Occasional diagonal line
            executePattern(spawnPatterns.DIAGONAL_LINE);
            break;
        case 'chill':
            // Single circle mostly
            createCircle();
            break;
        case 'hard':
            // Mild burst occasionally
            if (Math.random() < 0.4) executePattern(spawnPatterns.BURST); else createCircle();
            break;
        case 'anime':
            // Beginner-friendly: mostly single circles, sometimes cross
            if (Math.random() < 0.75) createCircle(); else executePattern(spawnPatterns.CROSS);
            break;
        default:
            // classic: single circle on beat
            if (shouldSpawnCircle()) {
                createCircle();
                lastSpawnTime = Date.now();
            }
            break;
    }
}

// Lose screen actions
if (retryButton) {
    retryButton.addEventListener('click', () => {
        if (loseScreen) loseScreen.classList.add('hidden');
        startGame(selectedStartLevel);
    });
}
if (homeButton) {
    homeButton.addEventListener('click', () => {
        returnToHomeScreen();
    });
}

// Load a song when the page loads (you can change this)
// Example: loadSong('song.mp3', 500);
// This loads 'song.mp3' with a 500ms offset

// Uncomment and modify the line below to load your song:
// loadSong('your-song-file.mp3', 0);
