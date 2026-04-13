const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const bootScreen = document.getElementById('bootScreen');
const bsod = document.getElementById('bsod');
const gameUI = document.getElementById('gameUI');
const scoreDisplay = document.getElementById('scoreDisplay');
const livesDisplay = document.getElementById('livesDisplay');
const bossHpContainer = document.getElementById('boss-hp-container');
const bossHpBar = document.getElementById('boss-hp-bar');

document.getElementById('terminalInput').focus();

let gameLoop;
let isPlaying = false;
let score = 0;
let lives = 1;

// Image Loading (with fallback)
const playerImg = new Image();
let playerImgLoaded = false;
playerImg.onload = () => { playerImgLoaded = true; };
playerImg.src = typeof GensokyoConfig !== 'undefined' ? GensokyoConfig.playerSpritePath : 'player.png';

const bossImg = new Image();
let bossImgLoaded = false;
bossImg.onload = () => { bossImgLoaded = true; };
bossImg.src = typeof GensokyoConfig !== 'undefined' ? GensokyoConfig.villainSpritePath : 'villain.png';

// Input handling
const keys = {
    ArrowUp: false, ArrowDown: false, ArrowLeft: false, ArrowRight: false,
    w: false, a: false, s: false, d: false,
    ' ': false, Shift: false
};

window.addEventListener('keydown', e => {
    if (isPlaying && (keys.hasOwnProperty(e.key) || e.key === ' ' || e.key === 'Shift')) {
        keys[e.key] = true;
        if(['ArrowUp', 'ArrowDown', ' ', 'Spacebar', 'Shift'].indexOf(e.key) > -1) {
            e.preventDefault();
        }
    }
});

window.addEventListener('keyup', e => {
    if (isPlaying && (keys.hasOwnProperty(e.key) || e.key === ' ' || e.key === 'Shift')) {
        keys[e.key] = false;
    }
});

class Player {
    constructor() {
        this.x = canvas.width / 2;
        this.y = canvas.height - 50;
        this.radius = 3; // LUNATIC: Tiny physical hitbox
        this.speed = 4.0; // Reduced from 5.5 for easier control
        this.color = '#00ffff';
        this.lastShotTime = 0;
        this.shotDelay = 60; // Faster shooting
        this.invulnerableTime = 0;
    }

    update(dt) {
        let dx = 0; let dy = 0;
        if (keys.ArrowLeft || keys.a) dx -= 1;
        if (keys.ArrowRight || keys.d) dx += 1;
        if (keys.ArrowUp || keys.w) dy -= 1;
        if (keys.ArrowDown || keys.s) dy += 1;

        if (dx !== 0 && dy !== 0) {
            const length = Math.sqrt(dx * dx + dy * dy);
            dx /= length; dy /= length;
        }

        // Focus Mode: hold Shift to slow down and weave between tight bullet patterns
        let currentSpeed = keys.Shift ? this.speed * 0.45 : this.speed;

        this.x += dx * currentSpeed;
        this.y += dy * currentSpeed;

        this.x = Math.max(15, Math.min(canvas.width - 15, this.x));
        this.y = Math.max(15, Math.min(canvas.height - 15, this.y));

        if (keys[' '] && Date.now() - this.lastShotTime > this.shotDelay) {
            playerBullets.push(new Bullet(this.x, this.y, 0, -18, '#bbbbff', 5, true));
            if (!keys.Shift) {
                // Wide spread when unfocused
                playerBullets.push(new Bullet(this.x-8, this.y+5, -2, -16, '#bbbbff', 3, true));
                playerBullets.push(new Bullet(this.x+8, this.y+5, 2, -16, '#bbbbff', 3, true));
            } else {
                // Concentrated damage when focused
                playerBullets.push(new Bullet(this.x-5, this.y, 0, -18, '#ffffff', 4, true));
                playerBullets.push(new Bullet(this.x+5, this.y, 0, -18, '#ffffff', 4, true));
            }
            this.lastShotTime = Date.now();
        }
        
        if (this.invulnerableTime > 0) {
            this.invulnerableTime -= dt;
        }
    }

    draw(ctx) {
        if (this.invulnerableTime > 0 && Math.floor(Date.now() / 100) % 2 === 0) return;
        
        if (playerImgLoaded) {
            const drawSize = 48; // Sprite render size
            ctx.drawImage(playerImg, this.x - drawSize/2, this.y - drawSize/2, drawSize, drawSize);
        } else {
            // Shape fallback
            ctx.beginPath();
            ctx.moveTo(this.x, this.y - 14);
            ctx.lineTo(this.x - 14, this.y + 14);
            ctx.lineTo(this.x + 14, this.y + 14);
            ctx.closePath();
            ctx.fillStyle = this.color;
            ctx.fill();
            ctx.shadowBlur = 10;
            ctx.shadowColor = this.color;
        }

        // Always draw the exact hitbox dot in the center for pixel-perfect dodges
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI*2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#ff0000';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

class Boss {
    constructor() {
        this.x = canvas.width / 2;
        this.y = 120;
        this.width = 64;
        this.height = 64;
        this.color = '#ff0000';
        this.maxHp = 4000;
        this.hp = this.maxHp;
        this.time = 0;
        this.attackPhase = 0;
        this.lastAttackTime = 0;
        this.targetX = this.x;
        this.moveTimer = 0;
    }

    update(dt) {
        this.time += dt;
        
        this.moveTimer -= dt;
        if (this.moveTimer <= 0) {
            this.targetX = 80 + Math.random() * (canvas.width - 160);
            this.moveTimer = 2000 + Math.random() * 1500; // Slower repositioning pauses
        }
        
        this.x += (this.targetX - this.x) * 0.03; // Smoother, slower movement to target

        if (this.hp < this.maxHp * 0.3) {
            this.attackPhase = 2; // Final desperation
        } else if (this.hp < this.maxHp * 0.6) {
             if (this.attackPhase === 0) this.attackPhase = 1;
        }

        // ===== LUNATIC MODE PATTERNS =====
        if (this.attackPhase === 0) {
            // Overlapping fast rings
            if (Math.random() < 0.12) {
                const numBullets = 28;
                for (let i = 0; i < numBullets; i++) {
                    const angle1 = (Math.PI * 2 / numBullets) * i + (this.time * 0.004);
                    enemyBullets.push(new Bullet(this.x, this.y, Math.cos(angle1)*1.5, Math.sin(angle1)*1.5, '#ff0055', 4, false));
                    
                    const angle2 = (Math.PI * 2 / numBullets) * i - (this.time * 0.003);
                    enemyBullets.push(new Bullet(this.x, this.y, Math.cos(angle2)*1.0, Math.sin(angle2)*1.0, '#bb00ff', 5, false));
                }
            }
        } else if (this.attackPhase === 1) {
            // Aggressive Aiming Stream
            if (Math.random() < 0.08) {
                const baseAngle = Math.atan2(player.y - this.y, player.x - this.x);
                for(let i=0; i<8; i++) {
                    setTimeout(() => {
                        enemyBullets.push(new Bullet(this.x, this.y, Math.cos(baseAngle-0.15)*2.0, Math.sin(baseAngle-0.15)*2.0, '#ffaa00', 5, false));
                        enemyBullets.push(new Bullet(this.x, this.y, Math.cos(baseAngle)*2.5, Math.sin(baseAngle)*2.5, '#ffffff', 6, false));
                        enemyBullets.push(new Bullet(this.x, this.y, Math.cos(baseAngle+0.15)*2.0, Math.sin(baseAngle+0.15)*2.0, '#ffaa00', 5, false));
                    }, i * 60);
                }
            }
        } else if (this.attackPhase === 2) {
             // Hell Phase: Thick walls and fast rains
             if (Math.random() < 0.7) {
                 const angle = Math.PI/2 + (Math.random()-0.5) * 2.8;
                 enemyBullets.push(new Bullet(this.x, this.y, Math.cos(angle)*1.8, Math.sin(angle)*1.8, '#00ff00', 5, false)); 
             }
             if (Math.random() < 0.3) {
                 enemyBullets.push(new Bullet(Math.random() * canvas.width, -10, 0, 1.5 + Math.random()*1.5, '#ff0000', 5, false)); 
             }
        }
        // =================================
        
        bossHpBar.style.width = `${(this.hp / this.maxHp) * 100}%`;
    }

    draw(ctx) {
        if (bossImgLoaded) {
            ctx.drawImage(bossImg, this.x - this.width/2, this.y - this.height/2, this.width, this.height);
        } else {
            ctx.fillStyle = this.color;
            ctx.fillRect(this.x - this.width/2, this.y - this.height/2, this.width, this.height);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.strokeRect(this.x - this.width/2 - 2, this.y - this.height/2 - 2, this.width + 4, this.height + 4);
        }
        
        ctx.fillStyle = '#fff';
        ctx.fillRect(this.x - 5, this.y - 5, 10, 10);
    }
}

class Bullet {
    constructor(x, y, vx, vy, color, radius, isPlayerBullet) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.color = color;
        // Lunatic bullets have visually larger glows but tight physical hitboxes handled in collision
        this.radius = radius; 
        this.isPlayerBullet = isPlayerBullet;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
    }

    draw(ctx) {
        ctx.beginPath();
        if(this.isPlayerBullet) {
            ctx.moveTo(this.x, this.y);
            ctx.lineTo(this.x, this.y - 20); // Longer player shots for flair
            ctx.strokeStyle = this.color;
            ctx.lineWidth = 3;
            ctx.stroke();
        } else {
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
            ctx.fillStyle = this.color;
            ctx.fill();
            ctx.shadowBlur = 10;
            ctx.shadowColor = this.color;
        }
        ctx.shadowBlur = 0;
    }
}

let player;
let boss;
let playerBullets = [];
let enemyBullets = [];
let lastTime = 0;

function resetGame() {
    player = new Player();
    boss = new Boss();
    playerBullets = [];
    enemyBullets = [];
    score = 0;
    lives = 1; // EXTREME HARDCORE: 1 Life
    scoreDisplay.innerText = `Score: ${score}`;
    livesDisplay.innerText = `Lives: ${lives}`;
    bossHpContainer.style.display = 'block';
    
    bsod.classList.add('hidden');
    gameUI.classList.remove('hidden');
    bootScreen.style.display = 'none';
    canvas.style.display = 'block';
}

function update(time) {
    if(!isPlaying) return;
    
    const dt = time - lastTime;
    lastTime = time;

    ctx.fillStyle = 'rgba(5, 5, 16, 0.5)'; 
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    player.update(dt);
    if(boss) boss.update(dt);

    for (let i = playerBullets.length - 1; i >= 0; i--) {
        let b = playerBullets[i];
        b.update();
        b.draw(ctx);
        
        if (boss && Math.abs(b.x - boss.x) < boss.width/2 && Math.abs(b.y - boss.y) < boss.height/2) {
            boss.hp -= (keys.Shift ? 8 : 10); // slightly less damage when focused
            score += 10;
            scoreDisplay.innerText = `Score: ${score}`;
            playerBullets.splice(i, 1);
            
            if (boss.hp <= 0) {
                winGame();
                return; 
            }
        } else if (b.y < 0) {
            playerBullets.splice(i, 1);
        }
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        let b = enemyBullets[i];
        b.update();
        b.draw(ctx);
        
        if (player.invulnerableTime <= 0) {
            const dist = Math.hypot(b.x - player.x, b.y - player.y);
            // Tight hitboxes for intense dodging
            if (dist < player.radius + (b.radius * 0.4)) {
                playerHit();
                enemyBullets.splice(i, 1);
                continue;
            }
        }
        
        if (b.x < -30 || b.x > canvas.width + 30 || b.y < -30 || b.y > canvas.height + 30) {
            enemyBullets.splice(i, 1);
        }
    }

    if(boss) boss.draw(ctx);
    player.draw(ctx);

    gameLoop = requestAnimationFrame(update);
}

function playerHit() {
    lives--;
    livesDisplay.innerText = `Lives: ${lives}`;
    if (lives <= 0) {
        loseGame();
    } else {
        enemyBullets = [];
        player.invulnerableTime = 2000;
    }
}

function loseGame() {
    isPlaying = false;
    cancelAnimationFrame(gameLoop);
    canvas.style.display = 'none';
    gameUI.classList.add('hidden');
    bsod.classList.remove('hidden');
    
    if (window.printToTerminal) {
         window.printToTerminal('FATAL ERROR. MEMORY OVERWRITTEN.', 'error-text');
         window.printToTerminal('H4kurei_Daemon: "Too slow..."', 'error-text');
    }
}

function winGame() {
    isPlaying = false;
    cancelAnimationFrame(gameLoop);
    boss = null; 
    enemyBullets = [];
    
    ctx.fillStyle = 'rgba(0, 255, 0, 0.4)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    setTimeout(() => {
        canvas.style.display = 'none';
        gameUI.classList.add('hidden');
        bootScreen.style.display = 'block';
        bootScreen.innerHTML = '<p class="success-text">LUNATIC RITUAL CLEARED.</p><p>Check terminal logs for Decryption Master Key.</p>';
        
        const flagName = (typeof GensokyoConfig !== 'undefined') ? GensokyoConfig.flagFileName : 'flag.txt';
        const flagContent = (typeof GensokyoConfig !== 'undefined') ? GensokyoConfig.flagContent : 'FLAG{VICTORY}';

        if (window.unlockFile) {
            window.unlockFile(flagName, flagContent);
        }
    }, 1500);
}

window.startGame = function() {
    if (isPlaying) {
        if(window.printToTerminal) window.printToTerminal('Process already running.', 'error-text');
        return;
    }
    resetGame();
    isPlaying = true;
    lastTime = performance.now();
    gameLoop = requestAnimationFrame(update);
    document.getElementById('terminalInput').blur();
};

window.addEventListener('keydown', e => {
    if (!bsod.classList.contains('hidden')) {
        bsod.classList.add('hidden');
        bootScreen.innerHTML = '<p>SYSTEM REBOOTED.</p><p>GENSOKYO.SYS TERMINAL CONNECTION REQUIRED...</p>';
        bootScreen.style.display = 'block';
        document.getElementById('terminalInput').focus();
    }
});
