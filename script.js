const canvas = document.getElementById('main-canvas');
const ctx = canvas.getContext('2d');
const launchBtn = document.getElementById('launch-btn');
const restartBtn = document.getElementById('restart-btn');
const saveBtn = document.getElementById('save-btn'); // 取得 save 按鈕
const jarEl = document.getElementById('jar');
const jarUi = document.getElementById('jar-ui');
const instructionText = document.getElementById('instruction-text');

// --- 素材設定區 ---
const ASSETS = {
    candyRed: 'redCandy.svg',      // 紅色糖果圖片
    candyBlue: 'blueCandy.svg',    // 藍色糖果圖片
    candyYellow: 'yellowCandy.svg',// 黃色糖果圖片

    // 行星圖片庫：可以新增任意數量的行星，只要鍵名以 'planet' 開頭即可
    // 程式會隨機從這些圖片中挑選來顯示，讓畫面更豐富
    planet1: 'redPlanet.svg',
    planet2: 'bluePlanet.svg',
    planet3: 'yellowPlanet.svg'
};
const loadedImages = {};

// 載入圖片的函式
function loadAssets() {
    Object.keys(ASSETS).forEach(key => {
        const img = new Image();
        img.src = ASSETS[key];
        img.onload = () => { loadedImages[key] = img; };
        // 如果載入失敗(例如檔案不存在)，就不會存入 loadedImages，程式會自動使用原本的繪圖方式
    });
}
// -------------------------------------------

const counts = { red: 0, blue: 0, yellow: 0 };
let width, height;
let state = 'SEA'; 
let transitionProgress = 0;
let cameraY = 0; 
let draggedCandy = null;

const candies = [];         
const inJarCandies = [];    
const stars = [];           
const clouds = [];          
const planets = [];         
const sparklesFar = [];     
const sparklesNear = [];    
let constellations = [];    

const COLORS = {
    red: '#FF5F5F',
    blue: '#5FBFFF',
    yellow: '#FFDF5F',
    sky: '#A5DEE4',
    sea: '#33A6B8',
    seaMid: '#2A8C9C',
    seaDark: '#1F6F7D',
    spaceTop: '#010204'
};

// 海面閃爍點
class Sparkle {
    constructor(isFar = true) {
        this.isFar = isFar;
        this.init();
    }
    init() {
        this.x = Math.random() * width;
        // 修改範圍：覆蓋整個海面 (height * 0.6 到 height)
        this.y = height * 0.6 + Math.random() * (height * 0.4);
        
        if (this.isFar) {
            // 遠處/細碎光點：尺寸變小 (0.1 ~ 0.7)
            this.size = Math.random() * 0.6 + 0.1;
        } else {
            // 近處/主要光點：尺寸變小 (0.3 ~ 1.3)
            this.size = Math.random() * 1.0 + 0.3;
        }
        this.opacity = Math.random();
        this.speed = 0.02 + Math.random() * 0.02; // 稍微加快閃爍速度
    }
    draw(alpha = 1) {
        this.opacity += this.speed;
        if (this.opacity > 1 || this.opacity < 0) this.speed *= -1;
        
        // 變亮：移除原本的 0.7 / 0.9 衰減，直接呈現
        const finalAlpha = this.opacity * alpha;
        
        ctx.fillStyle = `rgba(255, 255, 255, ${finalAlpha})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y + cameraY, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

// 互動糖果類別
class Candy {
    constructor() { this.init(true); }
    init(isFirst = false) {
        this.baseSize = 13;
        const side = Math.random() > 0.5 ? 1 : -1;
        const centerX = width / 2;
        let spawnX = isFirst ? (Math.random() * width) : (side > 0 ? width + 100 : -100);
        if (Math.abs(spawnX - centerX) < 220) {
            spawnX = centerX + (spawnX > centerX ? 280 : -280);
        }
        this.x = spawnX;
        this.baseY = height * 0.75 + (Math.random() - 0.5) * 120; 
        this.y = this.baseY;
        const types = ['red', 'blue', 'yellow'];
        this.type = types[Math.floor(Math.random() * types.length)];
        this.color = COLORS[this.type];
        this.speedX = (0.04 + Math.random() * 0.06) * -side;
        this.angle = Math.random() * Math.PI * 2;
        this.angleVel = 0.002 + Math.random() * 0.004;
        this.floatAmp = 5 + Math.random() * 5;
        this.isDragging = false;
        this.inJar = false;
        this.jarRelX = 0;
        this.jarRelY = 0;
        this.opacity = 0;
    }
    update() {
        if (this.isDragging || this.inJar) return;
        if (this.opacity < 1) this.opacity += 0.015;
        this.x += this.speedX;
        this.angle += this.angleVel;
        const centerX = width / 2;
        const distToCenter = Math.abs(this.x - centerX);
        let avoidanceY = distToCenter < 180 ? ((180 - distToCenter) / 180) * 120 : 0;
        this.y = this.baseY + avoidanceY + Math.sin(this.angle) * this.floatAmp;
        if (this.x < -150 || this.x > width + 150) this.init();
    }
    draw(alpha = 1) {
        ctx.save();
        ctx.globalAlpha = this.opacity * alpha;
        let drawX = this.x;
        let drawY = this.y + cameraY; 
        let currentSize = this.baseSize;

        if (this.inJar) {
            const jarRect = jarEl.getBoundingClientRect();
            drawX = jarRect.left + jarRect.width/2 + this.jarRelX;
            drawY = jarRect.top + jarRect.height - 30 + this.jarRelY; 
            currentSize = this.baseSize * 1.6; // 在罐子裡時放大 1.6 倍
        } else {
            const horizonY = height * 0.6;
            const normalizedY = Math.max(0, (this.y - horizonY) / (height - horizonY));
            const perspectiveScale = 0.4 + Math.pow(normalizedY, 2.0) * 4.0; 
            currentSize = this.baseSize * perspectiveScale;
        }

        // 判斷是否有對應的圖片素材
        let imgKey = '';
        if (this.type === 'red') imgKey = 'candyRed';
        else if (this.type === 'blue') imgKey = 'candyBlue';
        else if (this.type === 'yellow') imgKey = 'candyYellow';

        if (loadedImages[imgKey]) {
            // --- 使用圖片繪製 ---
            ctx.shadowBlur = (this.isDragging || this.inJar) ? 15 : 10;
            ctx.shadowColor = this.color;
            // 繪製圖片 (置中)
            // [修正] 使用 Math.floor 取整數座標與尺寸，避免 SVG 紋理因次像素渲染導致的閃爍
            ctx.drawImage(
                loadedImages[imgKey], 
                Math.floor(drawX - currentSize), 
                Math.floor(drawY - currentSize), 
                Math.floor(currentSize * 2), 
                Math.floor(currentSize * 2)
            );
        } else {
            // --- 原本的繪製方式 (Fallback) ---
            ctx.shadowBlur = (this.isDragging || this.inJar) ? 15 : 10;
            ctx.shadowColor = this.color;
            ctx.fillStyle = this.color;
            ctx.beginPath();
            ctx.arc(drawX, drawY, currentSize, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
    checkHit(mx, my) {
        const horizonY = height * 0.6;
        const normalizedY = Math.max(0, (this.y - horizonY) / (height - horizonY));
        const pScale = 0.4 + Math.pow(normalizedY, 2.0) * 4.0;
        return !this.inJar && Math.sqrt((mx - this.x)**2 + (my - (this.y + cameraY))**2) < this.baseSize * pScale * 4;
    }
}

// 雲朵類別
class Cloud {
    constructor() { this.reset(); }
    reset() {
        this.x = Math.random() * width;
        this.y = -Math.random() * height * 2.5 - 500;
        this.parts = [];
        const numParts = 12 + Math.floor(Math.random() * 8);
        const baseSize = 80 + Math.random() * 120;
        for(let i=0; i<numParts; i++){
            this.parts.push({
                dx: (Math.random() - 0.5) * baseSize * 3.5,
                dy: (Math.random() - 0.5) * baseSize * 1.5,
                r: baseSize * (0.8 + Math.random() * 1.3)
            });
        }
        this.speed = 50 + Math.random() * 80;
        this.alpha = 0.3 + Math.random() * 0.4;
    }
    draw(densityAlpha = 1, moveProgress = 0) {
        if (densityAlpha <= 0) return;
        ctx.save();
        ctx.fillStyle = `rgba(255, 255, 255, ${this.alpha * densityAlpha})`;
        this.parts.forEach(p => {
            ctx.beginPath();
            if(moveProgress > 0.05) {
                const stretch = 1 + moveProgress * 3.0;
                ctx.ellipse(this.x + p.dx, this.y + p.dy, p.r * (1/stretch), p.r * stretch, 0, 0, Math.PI * 2);
            } else {
                ctx.arc(this.x + p.dx, this.y + p.dy, p.r, 0, Math.PI * 2);
            }
            ctx.fill();
        });
        ctx.restore();
    }
    update(moveProgress) {
        this.y += this.speed * moveProgress * 15;
        if (this.y > height + 800) this.reset();
    }
}

// 星空與極光類別
class Star {
    constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.size = Math.random() * 1.8 + 0.5;
        this.opacity = Math.random();
        this.twinkle = 0.01 + Math.random() * 0.02;
    }
    draw(offsetY = 0, alpha = 1) {
        if (alpha <= 0) return;
        this.opacity += this.twinkle;
        if (this.opacity > 1 || this.opacity < 0) this.twinkle *= -1;
        ctx.fillStyle = `rgba(255, 255, 255, ${this.opacity * alpha})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y + offsetY, this.size, 0, Math.PI * 2);
        ctx.fill();
    }
}

class Planet {
    constructor(size, color) {
        // 修改生成位置：集中在畫面中央區域 (寬度 70%, 高度 60%)
        // 避免行星生成在太邊緣，導致畫面看起來空洞
        this.x = width / 2 + (Math.random() - 0.5) * width * 0.7;
        this.y = height / 2 + (Math.random() - 0.5) * height * 0.6;
        
        this.size = size;
        this.color = color;
        this.angle = Math.random() * Math.PI * 2; // 增加隨機旋轉角度，讓行星看起來更自然

        // 隨機從 ASSETS 中挑選一個以 'planet' 開頭的圖片鍵名
        const planetKeys = Object.keys(ASSETS).filter(k => k.startsWith('planet'));
        if (planetKeys.length > 0) {
            this.imgKey = planetKeys[Math.floor(Math.random() * planetKeys.length)];
        }
    }
    draw(offsetY = 0, alpha = 1) {
        if (alpha <= 0) return;
        ctx.save();
        ctx.globalAlpha = alpha;

        if (this.imgKey && loadedImages[this.imgKey]) {
            // --- 使用圖片繪製 ---
            const img = loadedImages[this.imgKey];
            ctx.shadowBlur = 60;
            ctx.shadowColor = this.color; // 保留原本的光暈顏色
            
            // 計算保持比例的寬高，避免扭曲
            const imgW = img.width || 1;
            const imgH = img.height || 1;
            const ratio = imgW / imgH;
            
            let drawW = this.size * 2;
            let drawH = this.size * 2;

            // 根據比例調整繪製尺寸
            if (ratio > 1) {
                // 圖片較寬，寬度固定，高度縮小
                drawH = drawW / ratio;
            } else {
                // 圖片較高，高度固定，寬度縮小
                drawW = drawH * ratio;
            }

            // 應用旋轉與繪製
            ctx.translate(this.x, this.y + offsetY);
            ctx.rotate(this.angle);
            ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
        } else {
            // --- 原本的繪製方式 (Fallback) ---
            let grad = ctx.createRadialGradient(this.x - this.size * 0.2, this.y + offsetY - this.size * 0.2, this.size * 0.1, this.x, this.y + offsetY, this.size);
            grad.addColorStop(0, this.color);
            grad.addColorStop(1, '#010204');
            ctx.fillStyle = grad;
            ctx.shadowBlur = 60;
            ctx.shadowColor = this.color;
            ctx.beginPath();
            ctx.arc(this.x, this.y + offsetY, this.size, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
}

// 核心初始化與畫布控制
function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

function init() {
    loadAssets(); // 啟動時載入圖片
    resize();
    
    // [新增] 設定圖片平滑品質為高品質，有助於減少縮放時的雜訊
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    for (let i = 0; i < 12; i++) candies.push(new Candy());
    for (let i = 0; i < 120; i++) clouds.push(new Cloud());
    
    // 變密：大幅增加光點數量
    for (let i = 0; i < 400; i++) sparklesFar.push(new Sparkle(true));
    for (let i = 0; i < 200; i++) sparklesNear.push(new Sparkle(false));
    
    requestAnimationFrame(loop);
}

function drawSun(alpha) {
    const x = width * 0.85;
    const y = height * 0.15 + cameraY; // 跟隨天空移動
    
    ctx.save();
    ctx.globalAlpha = alpha;
    
    // 太陽光暈
    const glow = ctx.createRadialGradient(x, y, 20, x, y, 150);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
    glow.addColorStop(0.4, 'rgba(255, 255, 255, 0.3)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 150, 0, Math.PI * 2);
    ctx.fill();

    // 太陽本體
    // 改用徑向漸層讓邊緣柔和，看起來更模糊
    const sunBody = ctx.createRadialGradient(x, y, 10, x, y, 45);
    sunBody.addColorStop(0, 'rgba(255, 255, 255, 1)');
    sunBody.addColorStop(0.6, 'rgba(255, 255, 255, 0.8)');
    sunBody.addColorStop(1, 'rgba(255, 255, 255, 0)'); // 邊緣完全透明，消除硬邊

    ctx.fillStyle = sunBody;
    ctx.shadowBlur = 60; // 增加模糊程度
    ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(x, y, 45, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();
}

function drawSea(alpha = 1) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = COLORS.sky;
    // 修改：讓天空背景固定填滿畫面，避免上升時上方出現黑底
    ctx.fillRect(0, 0, width, height); 
    
    drawSun(alpha); // 繪製陽光

    const time = Date.now() * 0.0005;
    const seaBaseY = height * 0.6 + cameraY;
    
    drawWave(seaBaseY - 12, COLORS.sea, 0.4, 0.004, time * 0.8, 15);
    sparklesFar.forEach(s => s.draw(alpha)); 
    drawWave(seaBaseY, COLORS.seaMid, 0.7, 0.006, time, 12);
    drawWave(seaBaseY + 18, COLORS.seaDark, 1, 0.008, time * 1.1, 10);
    sparklesNear.forEach(s => s.draw(alpha)); 
    candies.forEach(c => { c.update(); c.draw(alpha); });
    ctx.restore();
}

function drawWave(yBase, color, alpha, freq, t, amp) {
    // ctx 是全域變數 (CanvasRenderingContext2D)，負責所有的繪圖操作
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, yBase);
    for (let x = 0; x <= width; x += 40) {
        let y = yBase + Math.sin(x * freq + t) * amp;
        ctx.lineTo(x, y);
    }
    ctx.lineTo(width, yBase + Math.sin(width * freq + t) * amp);
    ctx.lineTo(width, height + yBase + 300); 
    ctx.lineTo(0, height + yBase + 300);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawTransition() {
    const moveProgress = transitionProgress; 
    cameraY = moveProgress * height * 4.5; 
    
    jarUi.style.transform = `translateY(${cameraY}px)`;
    jarUi.style.opacity = Math.max(0, 1 - moveProgress * 2.5);

    // 讓指示文字也跟著移動並淡出
    if (instructionText) {
        instructionText.style.transform = `translateY(${cameraY}px)`;
        instructionText.style.opacity = Math.max(0, 1 - moveProgress * 3);
    }

    drawSpaceBackground();
    const seaAlpha = Math.max(0, 1 - moveProgress * 2.5);
    drawSea(seaAlpha);

    // 雲層密度演算法 (薄 -> 厚 -> 薄)
    let cloudDensity = 0;
    if (transitionProgress < 0.3) {
        cloudDensity = transitionProgress * 3.33;
    } else if (transitionProgress < 0.7) {
        cloudDensity = 1.0; 
    } else {
        cloudDensity = Math.max(0, 1 - (transitionProgress - 0.7) * 3.33);
    }

    clouds.forEach(c => {
        c.update(moveProgress);
        c.draw(cloudDensity, moveProgress);
    });

    const spaceAlpha = transitionProgress > 0.85 ? (transitionProgress - 0.85) / 0.15 : 0;
    const spaceY = (1 - transitionProgress) * -height;

    if (spaceAlpha > 0) {
        if (counts.blue >= 5) drawAurora(spaceY, spaceAlpha);
        if (counts.yellow > 0) drawConstellations(spaceY, spaceAlpha);
        stars.forEach(s => s.draw(spaceY, spaceAlpha));
        planets.forEach(p => p.draw(spaceY, spaceAlpha));
    }

    if (transitionProgress > 0.3 && transitionProgress < 0.85) {
        const fogAlpha = Math.sin((transitionProgress - 0.3) / 0.55 * Math.PI) * 0.8;
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, fogAlpha)})`;
        ctx.fillRect(0, 0, width, height);
    }
}

function drawSpaceBackground() {
    const b = counts.blue;
    ctx.fillStyle = COLORS.spaceTop;
    ctx.fillRect(0, 0, width, height);

    if (b > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        const centerX = width / 2;
        const centerY = height * 0.35; 
        
        // 根據藍色糖果數量 (b) 決定漸層的豐富度與顏色變化
        // 確保 1~4 顆有明顯區別，且只有藍色影響背景
        
        let radius, stops;

        if (b === 1) {
            // 1顆: 單純的深藦色光暈
            radius = height * 0.8;
            stops = [
                { pos: 0, color: 'hsla(220, 70%, 60%, 0.4)' },
                { pos: 0.6, color: 'hsla(230, 50%, 20%, 0.2)' },
                { pos: 1, color: 'transparent' }
            ];
        } else if (b === 2) {
            // 2顆: 藍色轉青色，亮度提升
            radius = height * 0.9;
            stops = [
                { pos: 0, color: 'hsla(200, 80%, 70%, 0.5)' },
                { pos: 0.5, color: 'hsla(220, 60%, 30%, 0.3)' },
                { pos: 1, color: 'transparent' }
            ];
        } else if (b === 3) {
            // 3顆: 加入紫色調，層次更豐富
            radius = height * 1.0;
            stops = [
                { pos: 0, color: 'hsla(240, 90%, 75%, 0.6)' },
                { pos: 0.4, color: 'hsla(200, 70%, 40%, 0.4)' },
                { pos: 0.8, color: 'hsla(260, 60%, 15%, 0.2)' },
                { pos: 1, color: 'transparent' }
            ];
        } else {
            // 4顆以上: 強烈的星雲感，混合紫、藦、青
            radius = height * 1.2;
            stops = [
                { pos: 0, color: 'hsla(260, 100%, 80%, 0.7)' },
                { pos: 0.3, color: 'hsla(220, 90%, 50%, 0.5)' },
                { pos: 0.6, color: 'hsla(190, 80%, 30%, 0.3)' },
                { pos: 1, color: 'transparent' }
            ];
        }

        const grad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, radius);
        stops.forEach(s => grad.addColorStop(s.pos, s.color));
        
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
    }
}

function drawSpace() {
    drawSpaceBackground();
    if (counts.blue >= 5) drawAurora();
    if (counts.yellow > 0) drawConstellations();
    stars.forEach(s => s.draw());
    planets.forEach(p => p.draw());
}

function drawAurora(offsetY = 0, alpha = 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = alpha;
    let time = Date.now() * 0.0004;
    
    // 定義極光顏色層次池
    const allAuroraColors = [
        // 原本的三層 (基礎極光)
        { top: 'rgba(47, 255, 162, 0)', mid: 'rgba(47, 255, 162, 0.4)', bot: 'rgba(47, 255, 162, 0)' },
        { top: 'rgba(0, 242, 255, 0)', mid: 'rgba(0, 242, 255, 0.3)', bot: 'rgba(0, 242, 255, 0)' },
        { top: 'rgba(188, 59, 255, 0)', mid: 'rgba(188, 59, 255, 0.22)', bot: 'rgba(188, 59, 255, 0)' },
        // 新增的層次 (當藍色糖果超過5顆時出現)
        { top: 'rgba(255, 100, 150, 0)', mid: 'rgba(255, 100, 150, 0.25)', bot: 'rgba(255, 100, 150, 0)' }, // 粉紅
        { top: 'rgba(255, 220, 100, 0)', mid: 'rgba(255, 220, 100, 0.2)', bot: 'rgba(255, 220, 100, 0)' }   // 金黃
    ];

    // 計算要顯示幾層：5顆時顯示3層(原本樣式)，每多1顆多顯示1層，最多顯示全部
    let numLayers = 0;
    if (counts.blue >= 5) {
        numLayers = Math.min(allAuroraColors.length, 3 + (counts.blue - 5));
    }

    const activeColors = allAuroraColors.slice(0, numLayers);

    activeColors.forEach((colorSet, idx) => {
        const shift = time + (idx * 2);
        for (let i = 0; i <= width; i += 4) {
            const baseHeight = height * 0.35 + (idx * 45) + offsetY;
            const wave = Math.sin(i * 0.0015 + shift) * 70 + Math.cos(i * 0.003 - shift * 0.5) * 40;
            const targetY = baseHeight + wave;
            const gradient = ctx.createLinearGradient(0, targetY - 180, 0, targetY + 180);
            gradient.addColorStop(0, colorSet.top);
            gradient.addColorStop(0.5, colorSet.mid);
            gradient.addColorStop(1, colorSet.bot);
            ctx.fillStyle = gradient;
            const verticalDistortion = Math.sin(i * 0.1 + time * 8) * 12;
            ctx.fillRect(i, targetY - 180 + verticalDistortion, 4, 360);
        }
    });
    ctx.restore();
}

function generateConstellations() {
    const numClusters = counts.yellow; 
    const clusters = [];
    const usedStars = new Set();
    for (let i = 0; i < numClusters; i++) {
        let rootIdx = Math.floor(Math.random() * stars.length);
        if (usedStars.has(rootIdx)) continue;
        usedStars.add(rootIdx);
        const root = stars[rootIdx];
        let neighbors = stars
            .map((s, idx) => ({ idx, dist: Math.sqrt((s.x-root.x)**2 + (s.y-root.y)**2) }))
            .filter(item => item.idx !== rootIdx)
            .sort((a, b) => a.dist - b.dist)
            .slice(0, 4 + Math.floor(Math.random() * 3));
        const cluster = [rootIdx];
        neighbors.forEach(n => { cluster.push(n.idx); usedStars.add(n.idx); });
        clusters.push(cluster);
    }
    return clusters;
}

function drawConstellations(offsetY = 0, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.45 * alpha})`;
    ctx.lineWidth = 1.8;
    ctx.shadowBlur = 15;
    ctx.shadowColor = 'rgba(255, 255, 255, 0.8)';
    constellations.forEach(cluster => {
        ctx.beginPath();
        const root = stars[cluster[0]];
        ctx.moveTo(root.x, root.y + offsetY);
        for (let i = 1; i < cluster.length; i++) {
            const s = stars[cluster[i]];
            ctx.lineTo(s.x, s.y + offsetY);
        }
        if (cluster.length > 3) {
            const s3 = stars[cluster[3]];
            ctx.moveTo(root.x, root.y + offsetY);
            ctx.lineTo(s3.x, s3.y + offsetY);
        }
        ctx.stroke();
    });
    ctx.restore();
}

function loop() {
    ctx.clearRect(0, 0, width, height);
    if (state === 'SEA') {
        drawSea();
        inJarCandies.forEach(c => c.draw(1));
    }
    else if (state === 'TRANSITION') {
        drawTransition();
    }
    else if (state === 'SPACE') drawSpace();
    requestAnimationFrame(loop);
}

function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
}

function handleStart(e) {
    if (state !== 'SEA') return;
    const pos = getPointerPos(e);
    for (let i = candies.length - 1; i >= 0; i--) {
        if (candies[i].checkHit(pos.x, pos.y)) {
            draggedCandy = candies[i];
            draggedCandy.isDragging = true;
            break;
        }
    }
}

function handleMove(e) {
    if (!draggedCandy) return;
    const pos = getPointerPos(e);
    draggedCandy.x = pos.x;
    draggedCandy.y = pos.y - cameraY; 
    const rect = jarEl.getBoundingClientRect();
    if (pos.x > rect.left && pos.x < rect.right && pos.y > rect.top && pos.y < rect.bottom) {
        jarEl.classList.add('drag-over');
    } else {
        jarEl.classList.remove('drag-over');
    }
}

function handleEnd() {
    if (!draggedCandy) return;
    const rect = jarEl.getBoundingClientRect();
    const target = draggedCandy;
    const actualY = target.y + cameraY;
    if (target.x > rect.left && target.x < rect.right && actualY > rect.top && actualY < rect.bottom) {
        counts[target.type]++;
        target.inJar = true;
        target.isDragging = false;
        target.jarRelX = (Math.random() - 0.5) * 80;
        const totalInJar = inJarCandies.length;
        const stackHeight = Math.floor(totalInJar / 3) * 18;
        target.jarRelY = -stackHeight + (Math.random() - 0.5) * 10;
        const idx = candies.indexOf(target);
        if (idx > -1) candies.splice(idx, 1);
        inJarCandies.push(target);
        setTimeout(() => { if (state === 'SEA') candies.push(new Candy()); }, 500);
        gsap.from(target, { jarRelY: target.jarRelY - 100, duration: 0.5, ease: "bounce.out" });
    } else {
        const horizonY = height * 0.6;
        const finalY = Math.max(horizonY + 20, target.baseY);
        gsap.to(target, { 
            y: finalY, 
            duration: 0.8, 
            ease: "bounce.out",
            onUpdate: () => { target.baseY = target.y; }
        });
        target.isDragging = false;
    }
    draggedCandy = null;
    jarEl.classList.remove('drag-over');
}

canvas.addEventListener('mousedown', handleStart);
window.addEventListener('mousemove', handleMove);
window.addEventListener('mouseup', handleEnd);
canvas.addEventListener('touchstart', e => { e.preventDefault(); handleStart(e); }, { passive: false });
window.addEventListener('touchmove', e => { e.preventDefault(); handleMove(e); }, { passive: false });
window.addEventListener('touchend', handleEnd);

launchBtn.addEventListener('click', () => {
    if (inJarCandies.length === 0) return;
    state = 'TRANSITION';
    
    stars.length = 0; planets.length = 0;
    for (let i = 0; i < 400; i++) stars.push(new Star());
    counts.red = inJarCandies.filter(c => c.type === 'red').length;
    counts.blue = inJarCandies.filter(c => c.type === 'blue').length;
    counts.yellow = inJarCandies.filter(c => c.type === 'yellow').length;
    if (counts.red > 0) {
        for (let i = 0; i < counts.red; i++) {
            const pSize = 10 + Math.random() * 20 + (counts.red * 2.5);
            planets.push(new Planet(pSize, `hsl(${Math.random()*60}, 85%, 65%)`));
        }
    }
    constellations = generateConstellations();

    gsap.to(window, {
        transitionProgress: 1,
        duration: 2, // Changed from 3.5 to 2
        ease: "power2.inOut",
        onUpdate: () => { transitionProgress = window.transitionProgress; },
        onComplete: () => { 
            state = 'SPACE'; 
            restartBtn.classList.add('show');
            saveBtn.classList.add('show'); // 顯示 save 按鈕
            
            restartBtn.onclick = () => location.reload();
            
            // 截圖下載功能
            saveBtn.onclick = () => {
                const link = document.createElement('a');
                link.download = 'candy-space.png';
                link.href = canvas.toDataURL('image/png');
                link.click();
            };
        }
    });
});

window.addEventListener('resize', resize);
init();
