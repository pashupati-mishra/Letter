document.addEventListener("DOMContentLoaded", () => {
    // Alphabet Data
    const letters = "Aa,Bb,Cc,Dd,Ee,Ff,Gg,Hh,Ii,Jj,Kk,Ll,Mm,Nn,Oo,Pp,Qq,Rr,Ss,Tt,Uu,Vv,Ww,Xx,Yy,Zz".split(',');
    let currentIndex = 0;
    
    // Config
    const CANVAS_SIZE = window.innerWidth <= 500 ? 320 : 400;
    const TARGET_LINE_WIDTH = 50; // Increased for thicker dotted lines
    const DRAW_LINE_WIDTH = 40;   // Increased brush thickness for easier drawing
    const TARGET_COLOR = "#CBD5E0"; // Light gray for drawing line
    const DRAW_COLORS = ["#FF6B6B", "#4ECDC4", "#FFD166", "#9D4EDD", "#FF9F1C", "#38B2AC"];
    
    // DOM Elements
    const canvas = document.getElementById('tracing-canvas');
    // willReadFrequently optimizes the context for many getImageData calls
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    
    if (window.innerWidth <= 500) {
        canvas.width = CANVAS_SIZE;
        canvas.height = CANVAS_SIZE;
    }

    const btnPrev = document.getElementById('btn-prev');
    const btnNext = document.getElementById('btn-next');
    const btnClear = document.getElementById('btn-clear');
    const progressText = document.getElementById('progress-text');
    const successOverlay = document.getElementById('success-overlay');

    // State
    let isDrawing = false;
    let targetPixelCount = 0;
    let successAchieved = false;
    let lastX = 0;
    let lastY = 0;
    let currentColor = DRAW_COLORS[0];

    // Load progress
    let completedLetters = JSON.parse(localStorage.getItem('alphabetProgress') || '[]');
    updateProgressUI();

    // Sound Synthesizer function setup
    const playSuccessSound = () => {
        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            const actx = new AudioContext();
            const osc = actx.createOscillator();
            const gainNode = actx.createGain();
            
            osc.type = 'sine';
            osc.frequency.setValueAtTime(523.25, actx.currentTime); // C5 frequency
            osc.frequency.exponentialRampToValueAtTime(880, actx.currentTime + 0.1); // A5 frequency
            
            gainNode.gain.setValueAtTime(0, actx.currentTime);
            gainNode.gain.linearRampToValueAtTime(0.5, actx.currentTime + 0.05);
            gainNode.gain.exponentialRampToValueAtTime(0.01, actx.currentTime + 0.5);
            
            osc.connect(gainNode);
            gainNode.connect(actx.destination);
            osc.start();
            osc.stop(actx.currentTime + 0.5);
        } catch(e) {
            console.log("Audio API not supported");
        }
    };

    const speakLetter = (letter) => {
        if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            const words = {
                'A': 'Apple', 'B': 'Ball', 'C': 'Cat', 'D': 'Dog', 'E': 'Elephant',
                'F': 'Fish', 'G': 'Goat', 'H': 'Hat', 'I': 'Ice cream', 'J': 'Juice',
                'K': 'Kite', 'L': 'Lion', 'M': 'Monkey', 'N': 'Nest', 'O': 'Orange',
                'P': 'Pig', 'Q': 'Queen', 'R': 'Rabbit', 'S': 'Sun', 'T': 'Tiger',
                'U': 'Umbrella', 'V': 'Van', 'W': 'Water', 'X': 'Xylophone', 'Y': 'Yak', 'Z': 'Zebra'
            };
            const msg = new SpeechSynthesisUtterance(`${letter} for ${words[letter] || letter}`);
            msg.rate = 0.9;
            msg.pitch = 1.2;
            window.speechSynthesis.speak(msg);
        }
    };

    const speakSuccess = () => {
        if ('speechSynthesis' in window) {
            const feedbacks = ["Great job!", "Awesome!", "Well done!"];
            const msg = new SpeechSynthesisUtterance(feedbacks[Math.floor(Math.random() * feedbacks.length)]);
            msg.rate = 1.0;
            msg.pitch = 1.2;
            window.speechSynthesis.speak(msg);
        }
    };

    // Draw Target Letter on Canvas
    const drawTargetLetter = (letter) => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        ctx.font = `bold ${CANVAS_SIZE * 0.8}px 'Fredoka One', 'Nunito', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        
        // Draw dotted outline
        ctx.strokeStyle = TARGET_COLOR;
        ctx.lineWidth = TARGET_LINE_WIDTH;
        ctx.setLineDash([15, 20]); // Adjust gap and dash length for thick dashed line
        ctx.strokeText(letter, canvas.width / 2, canvas.height / 2 + (CANVAS_SIZE * 0.05));
        
        // Solid white inside target letter to distinguish from canvas background
        ctx.setLineDash([]);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(letter, canvas.width / 2, canvas.height / 2 + (CANVAS_SIZE * 0.05));
        
        calculateTargetPixels();
    };

    const calculateTargetPixels = () => {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        targetPixelCount = 0;
        
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 10) {
                targetPixelCount++;
            }
        }
    };

    // Initialize Canvas
    const initCanvasState = () => {
        successAchieved = false;
        successOverlay.classList.add('hidden');
        // Pick new random color for new drawing session
        currentColor = DRAW_COLORS[Math.floor(Math.random() * DRAW_COLORS.length)];
        drawTargetLetter(letters[currentIndex]);
        updateNavButtons();
    };

    const loadLetter = (index) => {
        currentIndex = index;
        initCanvasState();
        speakLetter(letters[currentIndex]);
    };

    // Drawing functionality
    const getCoordinates = (e) => {
        const rect = canvas.getBoundingClientRect();
        let x, y;
        
        if (e.touches && e.touches.length > 0) {
            x = e.touches[0].clientX - rect.left;
            y = e.touches[0].clientY - rect.top;
        } else {
            x = e.clientX - rect.left;
            y = e.clientY - rect.top;
        }
        
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        
        return {
            x: x * scaleX,
            y: y * scaleY
        };
    };

    const startDrawing = (e) => {
        if (successAchieved) return;
        e.preventDefault();
        isDrawing = true;
        const { x, y } = getCoordinates(e);
        lastX = x;
        lastY = y;
        
        // Ensure starting point is drawn
        ctx.beginPath();
        ctx.fillStyle = currentColor;
        ctx.arc(x, y, DRAW_LINE_WIDTH / 2, 0, Math.PI * 2);
        ctx.fill();
    };

    const draw = (e) => {
        if (!isDrawing || successAchieved) return;
        e.preventDefault();
        
        const { x, y } = getCoordinates(e);
        
        ctx.beginPath();
        ctx.moveTo(lastX, lastY);
        ctx.lineTo(x, y);
        ctx.strokeStyle = currentColor;
        ctx.lineWidth = DRAW_LINE_WIDTH;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        
        lastX = x;
        lastY = y;
    };

    const stopDrawing = (e) => {
        if (!isDrawing || successAchieved) return;
        e.preventDefault();
        isDrawing = false;
        checkTracingSuccess();
    };

    // Very simple trace validation
    const checkTracingSuccess = () => {
        if (targetPixelCount === 0) return;
        
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        
        const rColor = parseInt(currentColor.slice(1,3), 16);
        const gColor = parseInt(currentColor.slice(3,5), 16);
        const bColor = parseInt(currentColor.slice(5,7), 16);
        
        let matchingUserPixels = 0;
        
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i+1];
            const b = data[i+2];
            const a = data[i+3];
            
            // Check closeness to chosen brush color to register it as 'drawn' over target shape
            const isUserColor = Math.abs(r - rColor) < 35 && 
                                Math.abs(g - gColor) < 35 && 
                                Math.abs(b - bColor) < 35 &&
                                a > 150;
                                
            if (isUserColor) {
                matchingUserPixels++;
            }
        }
        
        // Ratio threshold of covered pixels against the target lines shape area
        const coverageRatio = matchingUserPixels / targetPixelCount;
        
        if (coverageRatio > 0.35) {
            handleSuccess();
        }
    };

    const handleSuccess = () => {
        successAchieved = true;
        
        successOverlay.classList.remove('hidden');
        canvas.classList.add('bounce');
        setTimeout(() => canvas.classList.remove('bounce'), 500);
        
        playSuccessSound();
        speakSuccess();
        
        const currentLetter = letters[currentIndex];
        if (!completedLetters.includes(currentLetter)) {
            completedLetters.push(currentLetter);
            localStorage.setItem('alphabetProgress', JSON.stringify(completedLetters));
            updateProgressUI();
        }
        
        setTimeout(() => {
            if (successAchieved && currentIndex < letters.length - 1) {
                loadLetter(currentIndex + 1);
            }
        }, 2500);
    };

    function updateProgressUI() {
        const total = 26;
        const pct = Math.round((completedLetters.length / total) * 100);
        progressText.textContent = `${completedLetters.length} / ${total}`;
        
        const progressFill = document.getElementById('progress-fill');
        if (progressFill) {
            progressFill.style.width = `${pct}%`;
        }
    }

    const updateNavButtons = () => {
        btnPrev.disabled = currentIndex === 0;
        btnNext.disabled = currentIndex === letters.length - 1;
    };

    // Event Registration
    canvas.addEventListener('mousedown', startDrawing);
    canvas.addEventListener('mousemove', draw);
    window.addEventListener('mouseup', stopDrawing);
    
    canvas.addEventListener('touchstart', startDrawing, { passive: false });
    canvas.addEventListener('touchmove', draw, { passive: false });
    window.addEventListener('touchend', stopDrawing, { passive: false });
    
    btnClear.addEventListener('click', () => {
        initCanvasState();
    });
    
    btnNext.addEventListener('click', () => {
        if (currentIndex < letters.length - 1) {
            loadLetter(currentIndex + 1);
        }
    });
    
    btnPrev.addEventListener('click', () => {
        if (currentIndex > 0) {
            loadLetter(currentIndex - 1);
        }
    });

    successOverlay.addEventListener('click', () => {
        if (currentIndex < letters.length - 1) {
            loadLetter(currentIndex + 1);
        } else {
            initCanvasState();
        }
    });

    // Handle initial audio block policies - trigger on first screen tap anywhere
    let initialSpeechDone = false;
    const initialSpeechHandler = () => {
        if (!initialSpeechDone) {
            speakLetter(letters[currentIndex]);
            initialSpeechDone = true;
            document.removeEventListener('mousedown', initialSpeechHandler);
            document.removeEventListener('touchstart', initialSpeechHandler);
        }
    };
    document.addEventListener('mousedown', initialSpeechHandler);
    document.addEventListener('touchstart', initialSpeechHandler);

    // Initial setup on load
    initCanvasState();
});
