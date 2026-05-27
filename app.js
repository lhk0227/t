/* --------------------------------------------------
   [신나는 우주 구구단 모험] 게임 로직 (app.js)
   브라우저 합성 오디오, 인터랙티브 캐릭터, 게임 루프 제어
-------------------------------------------------- */

// 1. 게임 전역 상태 객체
const gameState = {
    activeScreen: 'intro',
    gameMode: 'practice', // 'practice' 또는 'challenge'
    selectedDan: 2,       // 2 ~ 9 또는 'mix'
    sequentialOrder: true, // 순서대로(true) 또는 무작위로(false)
    soundEnabled: true,
    
    // 플레이 데이터
    currentQuestionIndex: 0,
    questions: [],
    score: 0,
    wrongAnswers: [],
    
    // 타이머 변수 (도전 모드용)
    timerId: null,
    timerDuration: 10, // 문제당 10초
    timerIntervalMs: 100, // 0.1초마다 타이머 게이지 갱신
    timeLeft: 0
};

// 2. DOM 요소 참조
const dom = {
    // 공통 및 헤더
    btnHome: document.getElementById('btn-home'),
    btnSound: document.getElementById('btn-sound'),
    soundOnIcon: document.getElementById('sound-on-icon'),
    soundOffIcon: document.getElementById('sound-off-icon'),
    
    // 스크린 컨테이너
    screenIntro: document.getElementById('screen-intro'),
    screenDanSelect: document.getElementById('screen-dan-select'),
    screenGame: document.getElementById('screen-game'),
    screenResult: document.getElementById('screen-result'),
    
    // 스크린 1: 인트로
    btnModePractice: document.getElementById('btn-mode-practice'),
    btnModeChallenge: document.getElementById('btn-mode-challenge'),
    
    // 스크린 2: 단 선택
    danButtons: document.querySelectorAll('.dan-btn'),
    btnOrderSequential: document.getElementById('btn-order-sequential'),
    btnOrderRandom: document.getElementById('btn-order-random'),
    btnDanBack: document.getElementById('btn-dan-back'),
    btnStartPractice: document.getElementById('btn-start-practice'),
    
    // 스크린 3: 게임 보드
    progressText: document.getElementById('progress-text'),
    starCount: document.getElementById('star-count'),
    timerWrapper: document.getElementById('timer-wrapper'),
    timerBar: document.getElementById('timer-bar'),
    gameChar: document.getElementById('game-char'),
    charSpeech: document.getElementById('char-speech'),
    num1: document.getElementById('num1'),
    num2: document.getElementById('num2'),
    answerInput: document.getElementById('answer-input'),
    numButtons: document.querySelectorAll('.num-btn'),
    
    // 스크린 4: 결과
    resultGreeting: document.getElementById('result-greeting'),
    resultSubtitle: document.getElementById('result-subtitle'),
    resultStarsContainer: document.getElementById('result-stars'),
    summaryScore: document.getElementById('summary-score'),
    summaryPercentage: document.getElementById('summary-percentage'),
    wrongAnswersSection: document.getElementById('wrong-answers-section'),
    wrongList: document.getElementById('wrong-list'),
    btnRetry: document.getElementById('btn-retry'),
    btnGoHome: document.getElementById('btn-go-home')
};

// 3. 브라우저 합성 사운드 효과 (Web Audio API)
// 외부 음원이 필요 없어 무겁지 않고 오류가 발생하지 않습니다.
const soundEffects = {
    ctx: null,
    
    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
    },
    
    play(freqs, duration, type = 'sine', slide = false) {
        if (!gameState.soundEnabled) return;
        this.init();
        
        // 오디오 컨텍스트가 정지 상태이면 재개
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
        
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = type;
        
        if (slide && freqs.length > 1) {
            osc.frequency.setValueAtTime(freqs[0], now);
            osc.frequency.exponentialRampToValueAtTime(freqs[1], now + duration);
        } else {
            osc.frequency.setValueAtTime(freqs[0], now);
            if (freqs.length > 1) {
                // 아르페지오/여러 음 재생
                let step = duration / freqs.length;
                for (let i = 1; i < freqs.length; i++) {
                    osc.frequency.setValueAtTime(freqs[i], now + (i * step));
                }
            }
        }
        
        // 볼륨 제어 (부드러운 페이드아웃으로 클릭 노이즈 방지)
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.start(now);
        osc.stop(now + duration);
    },
    
    click() {
        this.play([600], 0.08, 'sine');
    },
    
    success() {
        // 청량한 도-솔 화음 arpeggio
        this.play([523.25, 783.99, 1046.50], 0.35, 'triangle');
    },
    
    error() {
        // 아래로 미끄러지는 카툰풍 슬라이드
        this.play([220, 110], 0.4, 'sawtooth', true);
    },
    
    congrats() {
        // 화려한 상승 화음
        this.play([261.63, 329.63, 392.00, 523.25, 659.25, 783.99, 1046.50], 0.6, 'sine');
    }
};

// 4. 네비게이션 및 화면 전환 로직
function showScreen(screenId) {
    // 모든 화면 숨김
    dom.screenIntro.classList.remove('active');
    dom.screenDanSelect.classList.remove('active');
    dom.screenGame.classList.remove('active');
    dom.screenResult.classList.remove('active');
    
    // 대상 화면 활성화
    if (screenId === 'intro') {
        dom.screenIntro.classList.add('active');
        dom.btnHome.classList.add('hidden');
        gameState.activeScreen = 'intro';
    } else if (screenId === 'dan-select') {
        dom.screenDanSelect.classList.add('active');
        dom.btnHome.classList.remove('hidden');
        gameState.activeScreen = 'dan-select';
    } else if (screenId === 'game') {
        dom.screenGame.classList.add('active');
        dom.btnHome.classList.remove('hidden');
        gameState.activeScreen = 'game';
    } else if (screenId === 'result') {
        dom.screenResult.classList.add('active');
        dom.btnHome.classList.add('hidden'); // 결과 화면에서는 홈 버튼을 숨기고 아래 큰 카드 버튼 사용 유도
        gameState.activeScreen = 'result';
    }
}

// 5. 게임 메커니즘 & 도우미 함수
// 질문 배열 무작위 셔플
function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

// 귀여운 캐릭터 멘트 목록
const mascotPhrases = {
    start: ["구구단 우주 모험을 떠나볼까? 준비 완료!", "이번 문제도 식은 죽 먹기지? 힘내자!", "숫자 카드들을 잘 보고 정답을 맞춰봐!"],
    correct: ["천재 우주비행사 등장! 멋져요!", "정답이야! 넌 정말 대단해!", "우와, 우주선 엔진이 풀가동되었어!", "완벽해! 다음으로 넘어가자!"],
    wrong: ["괜찮아! 틀려도 다시 배우면 돼!", "아하, 조금 아깝다! 다음엔 맞출 수 있어!", "생각을 조금 더 다듬어볼까?", "다시 한 번 집중해보자, 화이팅!"],
    timeout: ["아이코! 우주선 시간초가 다 되었어!", "우주 폭풍이 지나갔어! 서둘러 다음 문제로!", "집중 집중! 시간이 지나가버렸어!"]
};

function getRandomPhrase(type) {
    const list = mascotPhrases[type];
    return list[Math.floor(Math.random() * list.length)];
}

function updateCharacterReaction(status, phraseText = null) {
    // 모든 상태 클래스 리셋
    dom.gameChar.className = 'game-character';
    dom.gameChar.querySelector('.char-sweat').classList.add('hidden');
    dom.gameChar.querySelector('.char-sparkle').classList.add('hidden');
    
    if (status === 'correct') {
        dom.gameChar.classList.add('correct');
        dom.gameChar.querySelector('.char-sparkle').classList.remove('hidden');
        dom.charSpeech.textContent = phraseText || getRandomPhrase('correct');
    } else if (status === 'wrong') {
        dom.gameChar.classList.add('wrong');
        dom.gameChar.querySelector('.char-sweat').classList.remove('hidden');
        dom.charSpeech.textContent = phraseText || getRandomPhrase('wrong');
    } else if (status === 'timeout') {
        dom.gameChar.classList.add('wrong');
        dom.gameChar.querySelector('.char-sweat').classList.remove('hidden');
        dom.charSpeech.textContent = phraseText || getRandomPhrase('timeout');
    } else {
        dom.gameChar.classList.add('idle');
        dom.charSpeech.textContent = phraseText || getRandomPhrase('start');
    }
}

// 6. 구구단 생성기
function generateQuestions() {
    gameState.questions = [];
    gameState.score = 0;
    gameState.wrongAnswers = [];
    gameState.currentQuestionIndex = 0;
    
    if (gameState.gameMode === 'practice') {
        const dan = gameState.selectedDan;
        
        if (dan === 'mix') {
            // 2단~9단 섞어서 10문항 무작위 추출
            const allPool = [];
            for (let d = 2; d <= 9; d++) {
                for (let n = 1; n <= 9; n++) {
                    allPool.push({ num1: d, num2: n, answer: d * n });
                }
            }
            shuffleArray(allPool);
            gameState.questions = allPool.slice(0, 10);
        } else {
            // 단일 단의 9개 문항 (d x 1 ~ d x 9)
            for (let n = 1; n <= 9; n++) {
                gameState.questions.push({
                    num1: parseInt(dan),
                    num2: n,
                    answer: parseInt(dan) * n
                });
            }
            // 순서 셔플 여부
            if (!gameState.sequentialOrder) {
                shuffleArray(gameState.questions);
            }
        }
    } else {
        // 도전 모드: 10개 문항 무작위 출제
        const challengePool = [];
        for (let d = 2; d <= 9; d++) {
            for (let n = 1; n <= 9; n++) {
                challengePool.push({ num1: d, num2: n, answer: d * n });
            }
        }
        shuffleArray(challengePool);
        gameState.questions = challengePool.slice(0, 10);
    }
}

// 7. 게임 플레이 로직
function startQuiz() {
    generateQuestions();
    dom.starCount.textContent = '0';
    showScreen('game');
    
    if (gameState.gameMode === 'challenge') {
        dom.timerWrapper.classList.remove('hidden');
    } else {
        dom.timerWrapper.classList.add('hidden');
    }
    
    loadQuestion(0);
}

function loadQuestion(index) {
    if (index >= gameState.questions.length) {
        finishGame();
        return;
    }
    
    gameState.currentQuestionIndex = index;
    const q = gameState.questions[index];
    
    // UI 업데이트
    dom.progressText.textContent = `${index + 1} / ${gameState.questions.length}`;
    dom.num1.textContent = q.num1;
    dom.num2.textContent = q.num2;
    
    dom.answerInput.value = '';
    dom.answerInput.className = 'answer-input';
    
    updateCharacterReaction('idle');
    
    // 도전 모드 타이머 가동
    if (gameState.gameMode === 'challenge') {
        startTimer();
    }
}

// 도전 모드 타이머 제어
function startTimer() {
    clearInterval(gameState.timerId);
    gameState.timeLeft = gameState.timerDuration;
    updateTimerUI();
    
    gameState.timerId = setInterval(() => {
        gameState.timeLeft -= gameState.timerIntervalMs / 1000;
        
        if (gameState.timeLeft <= 0) {
            gameState.timeLeft = 0;
            updateTimerUI();
            clearInterval(gameState.timerId);
            handleTimeout();
        } else {
            updateTimerUI();
        }
    }, gameState.timerIntervalMs);
}

function updateTimerUI() {
    const percentage = (gameState.timeLeft / gameState.timerDuration) * 100;
    dom.timerBar.style.width = `${percentage}%`;
    
    // 시간에 따른 위험 색상 피드백
    if (percentage < 30) {
        dom.timerBar.style.background = '#f87171'; // 위험 (코랄 레드)
    } else if (percentage < 60) {
        dom.timerBar.style.background = '#ffd43b'; // 주의 (경고 옐로우)
    } else {
        dom.timerBar.style.background = 'linear-gradient(to right, #4ade80, #ffd43b)';
    }
}

// 시간 초과 처리
function handleTimeout() {
    const q = gameState.questions[gameState.currentQuestionIndex];
    q.userAnswer = '';
    q.isCorrect = false;
    
    gameState.wrongAnswers.push({
        num1: q.num1,
        num2: q.num2,
        correctAnswer: q.answer,
        userAnswer: '미입력'
    });
    
    soundEffects.error();
    dom.answerInput.value = 'X';
    dom.answerInput.className = 'answer-input wrong';
    
    updateCharacterReaction('timeout');
    
    setTimeout(() => {
        loadQuestion(gameState.currentQuestionIndex + 1);
    }, 1500);
}

// 정답 확인 제출
function submitAnswer() {
    // 이미 정답 채점이 진행되어 깜빡거리는 중인 경우 중복 처리 방지
    if (dom.answerInput.classList.contains('correct') || dom.answerInput.classList.contains('wrong')) {
        return;
    }
    
    if (gameState.gameMode === 'challenge') {
        clearInterval(gameState.timerId);
    }
    
    const value = dom.answerInput.value.trim();
    if (value === '') return;
    
    const numericAnswer = parseInt(value);
    const q = gameState.questions[gameState.currentQuestionIndex];
    q.userAnswer = numericAnswer;
    
    if (numericAnswer === q.answer) {
        // 정답!
        q.isCorrect = true;
        gameState.score++;
        dom.starCount.textContent = gameState.score;
        
        soundEffects.success();
        dom.answerInput.className = 'answer-input correct';
        updateCharacterReaction('correct');
        
        // 가벼운 미니 폭죽 효과 터뜨리기
        confetti({
            particleCount: 50,
            spread: 60,
            origin: { y: 0.6 }
        });
        
        setTimeout(() => {
            loadQuestion(gameState.currentQuestionIndex + 1);
        }, 1200);
    } else {
        // 오답!
        q.isCorrect = false;
        gameState.wrongAnswers.push({
            num1: q.num1,
            num2: q.num2,
            correctAnswer: q.answer,
            userAnswer: numericAnswer
        });
        
        soundEffects.error();
        dom.answerInput.className = 'answer-input wrong';
        updateCharacterReaction('wrong');
        
        setTimeout(() => {
            loadQuestion(gameState.currentQuestionIndex + 1);
        }, 1600);
    }
}

// 키패드 입력 처리 함수
function handleInput(key) {
    if (key === 'clear') {
        // 지우기
        const val = dom.answerInput.value;
        if (val.length > 0) {
            dom.answerInput.value = val.slice(0, -1);
            soundEffects.click();
        }
    } else if (key === 'enter') {
        // 제출
        submitAnswer();
    } else {
        // 숫자 0~9
        const val = dom.answerInput.value;
        if (val.length < 2) {
            dom.answerInput.value = val + key;
            soundEffects.click();
            // 숫자패드를 누를 때 입력 진행중임을 보여주는 모션 추가
            dom.answerInput.classList.add('inputting');
            setTimeout(() => dom.answerInput.classList.remove('inputting'), 150);
        }
    }
}

// 8. 결과 화면 채점 및 축하
function finishGame() {
    showScreen('result');
    soundEffects.congrats();
    
    const total = gameState.questions.length;
    const score = gameState.score;
    const percentage = Math.round((score / total) * 100);
    
    dom.summaryScore.textContent = `${score} / ${total}`;
    dom.summaryPercentage.textContent = `${percentage}%`;
    
    // 점수대별 평가 문구 및 아바타
    let ratingStars = 0;
    if (percentage === 100) {
        dom.resultGreeting.textContent = "🏅 구구단 마스터 탄생!";
        dom.resultSubtitle.textContent = "단 한 문제도 틀리지 않고 다 맞췄어요! 우주 최고!";
        ratingStars = 3;
        
        // 100점 만점을 축하하는 화려한 3단 폭죽 릴레이
        let end = Date.now() + (2 * 1000);
        (function frame() {
            confetti({
                particleCount: 5,
                angle: 60,
                spread: 55,
                origin: { x: 0 }
            });
            confetti({
                particleCount: 5,
                angle: 120,
                spread: 55,
                origin: { x: 1 }
            });
            
            if (Date.now() < end) {
                requestAnimationFrame(frame);
            }
        }());
    } else if (percentage >= 70) {
        dom.resultGreeting.textContent = "🚀 대단한 실력이에요!";
        dom.resultSubtitle.textContent = "아주 훌륭해요! 조금만 더 연습하면 최고 마스터가 될 수 있어요!";
        ratingStars = 2;
    } else if (percentage >= 40) {
        dom.resultGreeting.textContent = "🌟 잘하고 있어요!";
        dom.resultSubtitle.textContent = "기초가 아주 튼튼해요! 단별 연습으로 실력을 더 키워봐요!";
        ratingStars = 1;
    } else {
        dom.resultGreeting.textContent = "🛰️ 한 걸음씩 차근차근!";
        dom.resultSubtitle.textContent = "어려워도 괜찮아요! 토토와 함께 천천히 다시 연습해볼까요?";
        ratingStars = 0;
    }
    
    // 별점 UI 적용
    const starSpans = dom.resultStarsContainer.querySelectorAll('.big-star');
    starSpans.forEach((span, idx) => {
        span.classList.remove('active');
        if (idx < ratingStars) {
            // 시간차를 두고 별이 또로롱 켜지는 효과 연출
            setTimeout(() => {
                span.classList.add('active');
            }, (idx + 1) * 250);
        }
    });
    
    // 오답노트 렌더링
    dom.wrongList.innerHTML = '';
    if (gameState.wrongAnswers.length > 0) {
        dom.wrongAnswersSection.classList.remove('hidden');
        gameState.wrongAnswers.forEach(item => {
            const row = document.createElement('div');
            row.className = 'wrong-item';
            row.innerHTML = `
                <span class="wrong-eq">${item.num1} × ${item.num2} = </span>
                <div>
                    <span class="wrong-user">${item.userAnswer}</span>
                    <span class="wrong-correct">${item.correctAnswer}</span>
                </div>
            `;
            dom.wrongList.appendChild(row);
        });
    } else {
        dom.wrongAnswersSection.classList.add('hidden');
    }
}

// 9. 이벤트 리스너 바인딩
function initEventListeners() {
    // 소리 토글 버튼
    dom.btnSound.addEventListener('click', () => {
        gameState.soundEnabled = !gameState.soundEnabled;
        if (gameState.soundEnabled) {
            dom.soundOnIcon.classList.remove('hidden');
            dom.soundOffIcon.classList.add('hidden');
            soundEffects.click();
        } else {
            dom.soundOnIcon.classList.add('hidden');
            dom.soundOffIcon.classList.remove('hidden');
        }
    });
    
    // 홈 버튼
    dom.btnHome.addEventListener('click', () => {
        soundEffects.click();
        clearInterval(gameState.timerId);
        showScreen('intro');
    });
    
    // 메인화면: 연습 모드 선택
    dom.btnModePractice.addEventListener('click', () => {
        soundEffects.click();
        gameState.gameMode = 'practice';
        showScreen('dan-select');
    });
    
    // 메인화면: 도전 모드 선택
    dom.btnModeChallenge.addEventListener('click', () => {
        soundEffects.click();
        gameState.gameMode = 'challenge';
        startQuiz();
    });
    
    // 단별 연습: 단 버튼 클릭
    dom.danButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            soundEffects.click();
            // 다른 활성 단 해제
            dom.danButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            const danVal = btn.getAttribute('data-dan');
            gameState.selectedDan = danVal;
        });
    });
    
    // 단별 연습: 출제 순서 토글
    dom.btnOrderSequential.addEventListener('click', () => {
        soundEffects.click();
        dom.btnOrderSequential.classList.add('active');
        dom.btnOrderRandom.classList.remove('active');
        gameState.sequentialOrder = true;
    });
    
    dom.btnOrderRandom.addEventListener('click', () => {
        soundEffects.click();
        dom.btnOrderRandom.classList.add('active');
        dom.btnOrderSequential.classList.remove('active');
        gameState.sequentialOrder = false;
    });
    
    // 단 선택 화면 뒤로가기
    dom.btnDanBack.addEventListener('click', () => {
        soundEffects.click();
        showScreen('intro');
    });
    
    // 단별 연습 시작하기
    dom.btnStartPractice.addEventListener('click', () => {
        soundEffects.click();
        // 만약 선택된 단 버튼이 활성화되어 있지 않다면 기본값인 2단으로 셋팅
        const activeDanBtn = document.querySelector('.dan-btn.active');
        if (!activeDanBtn) {
            // 2단 버튼 강제 활성화
            const defaultBtn = document.querySelector('.dan-btn[data-dan="2"]');
            if (defaultBtn) defaultBtn.click();
        }
        startQuiz();
    });
    
    // 결과 화면 액션 버튼
    dom.btnRetry.addEventListener('click', () => {
        soundEffects.click();
        startQuiz();
    });
    
    dom.btnGoHome.addEventListener('click', () => {
        soundEffects.click();
        showScreen('intro');
    });
    
    // 가상 키패드 버튼 바인딩
    dom.numButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.getAttribute('data-val');
            handleInput(val);
        });
    });
    
    // PC 데스크톱용 키보드 입력 매핑
    document.addEventListener('keydown', (e) => {
        if (gameState.activeScreen !== 'game') return;
        
        if (e.key >= '0' && e.key <= '9') {
            handleInput(e.key);
        } else if (e.key === 'Backspace') {
            handleInput('clear');
        } else if (e.key === 'Enter') {
            handleInput('enter');
        }
    });
}

// 10. 초기화 부팅
window.addEventListener('DOMContentLoaded', () => {
    // 2단 버튼 기본으로 활성화 해두기
    const defaultBtn = document.querySelector('.dan-btn[data-dan="2"]');
    if (defaultBtn) {
        defaultBtn.classList.add('active');
        gameState.selectedDan = 2;
    }
    
    initEventListeners();
    showScreen('intro');
});
