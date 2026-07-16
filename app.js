// ====== YOUR FIREBASE CONFIGURATION ======
const firebaseConfig = {
    apiKey: "AIzaSyB_W0c536r7gTLiBQRa6UrHCCHLvFwfc2k",
    authDomain: "saru-83872.firebaseapp.com",
    databaseURL: "https://saru-83872-default-rtdb.firebaseio.com",
    projectId: "saru-83872",
    storageBucket: "saru-83872.firebasestorage.app.appspot.com",
    messagingSenderId: "218292602494",
    appId: "1:218292602494:web:47c4e093f2aff09f3c7a2f"
};
// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const database = firebase.database();

// State Engine
const appState = {
    currentUser: null,
    onlineUsers: {},
    avatarPaintColor: "#4f46e5",
    avatarEraserActive: false,
    selectedStickerBase64: null,
    activeServerId: "global-lobby", 
    gKeyPressCount: 0,
    theme: "saru-dark"
};

let phaserGame = null;
let gameSceneContext = null;
let phaserPlayers = {};
let avatarEditorGrid = new Array(256).fill(null);

const paletteColors = ["#4f46e5", "#3b82f6", "#10b981", "#ef4444", "#f59e0b", "#ec4899", "#8b5cf6", "#ffffff", "#111827", "#000000"];

// ====== INTERFACE MODAL TOGGLE ======
function toggleModal(modalId, show) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    if (show) {
        modal.classList.remove("hidden");
    } else {
        modal.classList.add("hidden");
    }
}

// ====== BGM CONTROLLER ======
function startSandboxMusic() {
    const audioEl = document.getElementById("bgm-player");
    if (!audioEl) return;
    
    // Updated: Match folder names 'file1.mp3.mp3' & 'file2.mp3.mp3'
    const tracks = ["file1.mp3.mp3", "file2.mp3.mp3"];
    const chosenTrack = tracks[Math.floor(Math.random() * tracks.length)];
    
    audioEl.src = chosenTrack;
    audioEl.play().catch(e => {
        console.log("Audio waiting for user gesture input: ", e.message);
    });
}

function stopSandboxMusic() {
    const audioEl = document.getElementById("bgm-player");
    if (audioEl) {
        audioEl.pause();
    }
}

// ====== WALKTHROUGH TUTORIAL SYSTEM ======
const tutorialSteps = [
    {
        icon: "👋",
        title: "Welcome to Saru!",
        desc: "Let's complete a quick walkthrough tour to learn your creative multi-server workspace.",
    },
    {
        icon: "➕",
        title: "Create Servers & Rooms!",
        desc: "Click the green plus button in the left sidebar to start your own distinct workspace and chat channel.",
    },
    {
        icon: "🎨",
        title: "Paint Pixel Badges!",
        desc: "Click the settings gear near your name at the bottom to design custom pixel avatar art tags dynamically.",
    },
    {
        icon: "🏷️",
        title: "Send Custom Stickers!",
        desc: "Click the upload icon next to your chat bar to upload raw image assets and display them in your channel chats!"
    }
];
let currentTutorialIndex = 0;

function startTutorialFlow() {
    const overlay = document.getElementById("tutorial-overlay");
    if (!overlay) return;
    currentTutorialIndex = 0;
    renderTutorialStep();
    overlay.classList.remove("hidden");
}

function renderTutorialStep() {
    const step = tutorialSteps[currentTutorialIndex];
    document.getElementById("tutorial-step-icon").innerText = step.icon;
    document.getElementById("tutorial-step-title").innerText = step.title;
    document.getElementById("tutorial-step-desc").innerText = step.desc;
    document.getElementById("tutorial-step-indicator").innerText = `Step ${currentTutorialIndex + 1} of ${tutorialSteps.length}`;
}

document.getElementById("tutorial-next-btn").onclick = () => {
    if (currentTutorialIndex < tutorialSteps.length - 1) {
        currentTutorialIndex++;
        renderTutorialStep();
    } else {
        document.getElementById("tutorial-overlay").classList.add("hidden");
        if (appState.currentUser) {
            database.ref('users/' + appState.currentUser.uid).update({ tutorialCompleted: true });
        }
    }
};

// ====== DISCORD-STYLE MULTI-SERVER ARCHITECTURE ======
function initServerEngine() {
    document.getElementById("create-server-trigger-btn").onclick = () => {
        toggleModal("create-server-modal", true);
    };

    database.ref('servers').on('value', (snapshot) => {
        const container = document.getElementById("dynamic-servers-container");
        container.innerHTML = "";
        
        appendServerButton("global-lobby", "Saru Lobby", "pixil-frame-0.png");

        snapshot.forEach((child) => {
            const server = child.val();
            appendServerButton(server.id, server.name, "pixil-frame-0.png");
        });
    });

    document.getElementById("server-creation-form").onsubmit = async (e) => {
        e.preventDefault();
        const nameInput = document.getElementById("new-server-name");
        const serverName = nameInput.value.trim();
        if (!serverName) return;

        const serverId = "server-" + Date.now();
        await database.ref('servers/' + serverId).set({
            id: serverId,
            name: serverName,
            created_by: appState.currentUser.uid
        });

        nameInput.value = "";
        toggleModal("create-server-modal", false);
        switchServerContext(serverId, serverName);
    };
}

function appendServerButton(id, name, imgUrl) {
    const container = document.getElementById("dynamic-servers-container");
    const isActive = appState.activeServerId === id;
    
    const btn = document.createElement("button");
    btn.className = `w-12 h-12 rounded-3xl hover:rounded-2xl flex items-center justify-center transition-all duration-300 relative group border-2 ${
        isActive ? 'border-indigo-500 bg-indigo-950 rounded-2xl' : 'border-transparent bg-gray-850 hover:bg-indigo-650'
    }`;
    btn.innerHTML = `
        <img src="${imgUrl}" class="w-7 h-7 pixelated" alt="${name}">
        <span class="absolute left-16 bg-gray-900 text-white px-2 py-1 text-xs rounded shadow-md whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-50">${name}</span>
    `;
    
    btn.onclick = () => switchServerContext(id, name);
    container.appendChild(btn);
}

function switchServerContext(id, name) {
    appState.activeServerId = id;
    document.getElementById("active-server-display-name").innerText = name;
    document.getElementById("header-channel-name").innerText = name.toLowerCase().replace(/\s+/g, '-');
    document.getElementById("chat-input").placeholder = `Send a message in #${name.toLowerCase().replace(/\s+/g, '-')}`;
    
    initLiveListeners();
    
    if (phaserGame && gameSceneContext) {
        resetGameSceneContext();
    }
}

// ====== STANDARD EMAIL & PASSWORD AUTHENTICATION ======
let isSignUpMode = false;

const authPortal = document.getElementById("auth-portal");
const mainApp = document.getElementById("main-app");
const authForm = document.getElementById("auth-form");
const authToggleBtn = document.getElementById("auth-toggle-btn");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const authErrorMsg = document.getElementById("auth-error-msg");
const usernameFieldContainer = document.getElementById("username-field-container");
const usernameInput = document.getElementById("auth-username");

authToggleBtn.onclick = () => {
    isSignUpMode = !isSignUpMode;
    if (isSignUpMode) {
        document.getElementById("auth-title").innerText = "Create Account";
        document.getElementById("auth-subtitle").innerText = "Sign up with an email and username to join Saru";
        authSubmitBtn.innerText = "Sign Up";
        authToggleBtn.innerText = "Already have an account? Sign In";
        usernameFieldContainer.classList.remove("hidden");
        usernameInput.required = true;
    } else {
        document.getElementById("auth-title").innerText = "Sign In";
        document.getElementById("auth-subtitle").innerText = "Enter your email and password to continue";
        authSubmitBtn.innerText = "Sign In";
        authToggleBtn.innerText = "Need an account? Sign Up";
        usernameFieldContainer.classList.add("hidden");
        usernameInput.required = false;
    }
};

authForm.onsubmit = async (e) => {
    e.preventDefault();
    authErrorMsg.classList.add("hidden");

    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value.trim();
    const username = usernameInput.value.trim();

    if (isSignUpMode && !username) {
        showAuthError("Please provide a username.");
        return;
    }

    try {
        if (isSignUpMode) {
            const userCheck = await database.ref('usernames/' + username.toLowerCase()).once('value');
            if (userCheck.exists()) {
                throw new Error("This username is already taken! Try another one.");
            }

            const userCredential = await auth.createUserWithEmailAndPassword(email, password);
            const user = userCredential.user;
            
            await database.ref('usernames/' + username.toLowerCase()).set(user.uid);
            await database.ref('users/' + user.uid).set({
                username: username,
                email: email,
                status: "Exploring the space! 🚀",
                uid: user.uid,
                avatar: "", 
                stickers: [],
                tutorialCompleted: false,
                theme: "saru-dark"
            });
        } else {
            await auth.signInWithEmailAndPassword(email, password);
        }
    } catch (err) {
        showAuthError(err.message);
    }
};

function showAuthError(text) {
    authErrorMsg.innerText = text;
    authErrorMsg.classList.remove("hidden");
}

auth.onAuthStateChanged((user) => {
    if (user) {
        authPortal.classList.add("hidden");
        mainApp.classList.remove("hidden");
        
        database.ref('users/' + user.uid).on('value', (snapshot) => {
            const data = snapshot.val();
            appState.currentUser = data;
            if (appState.currentUser) {
                // Populate Account settings text details
                document.getElementById("settings-info-username").innerText = appState.currentUser.username;
                document.getElementById("settings-info-email").innerText = appState.currentUser.email || "No email assigned";
                
                document.getElementById("profile-display-name").innerText = appState.currentUser.username;
                document.getElementById("profile-status-text").innerText = appState.currentUser.status;
                
                const badge = document.getElementById("profile-badge");
                if (appState.currentUser.avatar) {
                    badge.innerHTML = `<img src="${appState.currentUser.avatar}" class="w-full h-full rounded-full pixelated" />`;
                } else {
                    badge.innerHTML = `<img src="pixil-frame-0.png" class="w-6 h-6 pixelated mt-1" />`;
                }
                
                document.getElementById("input-status").value = appState.currentUser.status;
                
                // Apply theme presets dynamically
                if (appState.currentUser.theme) {
                    applySelectedThemeOnUI(appState.currentUser.theme);
                }

                renderStickersBar();
                initServerEngine();

                if (data.tutorialCompleted === false) {
                    startTutorialFlow();
                }
            }
        });

        const userStatusRef = database.ref('users/' + user.uid);
        userStatusRef.update({ online: true });
        userStatusRef.onDisconnect().update({ online: false });

        initLiveListeners();
    } else {
        authPortal.classList.remove("hidden");
        mainApp.classList.add("hidden");
    }
});

document.getElementById("logout-btn").onclick = () => {
    if (appState.currentUser) {
        database.ref('users/' + appState.currentUser.uid).update({ online: false });
    }
    stopSandboxMusic();
    auth.signOut();
};

// ====== SYNC ENGINE (MESSAGES & PRESENCE) ======
function initLiveListeners() {
    const chatMsgs = document.getElementById("chat-messages");
    chatMsgs.innerHTML = "";
    
    database.ref('messages/' + appState.activeServerId).off();
    
    database.ref('messages/' + appState.activeServerId).limitToLast(50).on('child_added', (snapshot) => {
        const msg = snapshot.val();
        appendChatMessage(msg.sender, msg.text, msg.senderUid === appState.currentUser.uid, msg.avatar, msg.isSticker);
    });

    database.ref('users').on('value', (snapshot) => {
        const usersList = document.getElementById("friends-list");
        usersList.innerHTML = "";
        appState.onlineUsers = {};

        snapshot.forEach((childSnapshot) => {
            const user = childSnapshot.val();
            if (user.online) {
                appState.onlineUsers[user.uid] = user;
                
                const row = document.createElement("div");
                row.className = "flex items-center justify-between p-2 rounded-lg text-xs text-gray-400 hover:bg-theme-card";
                
                const avatarImg = user.avatar 
                    ? `<img src="${user.avatar}" class="w-5 h-5 rounded-full pixelated bg-gray-850 mr-2" />`
                    : `<img src="pixil-frame-0.png" class="w-5 h-5 pixelated mr-2" />`;

                row.innerHTML = `
                    <div class="flex items-center min-w-0">
                        ${avatarImg}
                        <span class="truncate font-semibold">${user.username}</span>
                    </div>
                    <span class="w-2 h-2 rounded-full bg-emerald-500"></span>
                `;
                usersList.appendChild(row);
            }
        });
    });
}

function toggleStickerTray() {
    const tray = document.getElementById("custom-emoji-tray");
    if (tray) tray.classList.toggle("hidden");
}

document.getElementById("chat-form").onsubmit = (e) => {
    e.preventDefault();
    const input = document.getElementById("chat-input");
    const val = input.value.trim();
    if (!val || !appState.currentUser) return;

    database.ref('messages/' + appState.activeServerId).push({
        sender: appState.currentUser.username,
        senderUid: appState.currentUser.uid,
        text: val,
        avatar: appState.currentUser.avatar || "",
        isSticker: false,
        timestamp: Date.now()
    });
    input.value = "";
};

function appendChatMessage(sender, text, isMe, avatarUrl, isSticker) {
    const container = document.getElementById("chat-messages");
    const row = document.createElement("div");
    row.className = "message-entry flex items-start space-x-3 py-1";
    
    const avatarEl = avatarUrl 
        ? `<img src="${avatarUrl}" class="w-8 h-8 rounded-full pixelated bg-gray-900 flex-shrink-0 border border-theme" />`
        : `<img src="pixil-frame-0.png" class="w-8 h-8 pixelated flex-shrink-0" />`;

    let contentEl = `<p class="text-xs text-gray-300 leading-relaxed mt-1 break-words">${text}</p>`;
    if (isSticker) {
        contentEl = `<img src="${text}" class="w-24 h-24 mt-1 object-contain bg-theme-app p-1.5 rounded-xl border border-theme" />`;
    }

    row.innerHTML = `
        ${avatarEl}
        <div class="min-w-0">
            <div class="flex items-baseline space-x-2">
                <span class="text-xs font-bold text-theme-accent">${sender}</span>
            </div>
            ${contentEl}
        </div>
    `;
    container.appendChild(row);
    container.scrollTop = container.scrollHeight;
}

// ====== DISCORD-STYLE MULTI-TAB NAVIGATION ROUTING ======
function switchSettingsTab(tabName) {
    const tabs = ["account", "badge", "themes"];
    tabs.forEach((tab) => {
        const viewEl = document.getElementById(`settings-tab-${tab}`);
        const buttonEl = document.getElementById(`tab-btn-${tab}`);
        
        if (tab === tabName) {
            viewEl.classList.remove("hidden");
            buttonEl.classList.add("bg-theme-accent", "text-white");
            buttonEl.classList.remove("text-gray-400");
        } else {
            viewEl.classList.add("hidden");
            buttonEl.classList.remove("bg-theme-accent", "text-white");
            buttonEl.classList.add("text-gray-400");
        }
    });

    if (tabName === "badge") {
        initSettingsCanvas();
    }
}

// ====== EDIT FIELDS UTILITY HELPER ======
async function editAccountField(field) {
    if (!appState.currentUser) return;
    
    const currentValue = field === "username" ? appState.currentUser.username : appState.currentUser.email;
    const promptValue = prompt(`Enter new ${field}:`, currentValue);
    
    if (promptValue && promptValue.trim() !== "" && promptValue.trim() !== currentValue) {
        const newValue = promptValue.trim();
        try {
            if (field === "username") {
                const userCheck = await database.ref('usernames/' + newValue.toLowerCase()).once('value');
                if (userCheck.exists()) {
                    alert("This username is already taken!");
                    return;
                }
                
                // Set username reference pointers
                await database.ref('usernames/' + newValue.toLowerCase()).set(appState.currentUser.uid);
                await database.ref('usernames/' + appState.currentUser.username.toLowerCase()).remove();
                await database.ref('users/' + appState.currentUser.uid).update({ username: newValue });
            } else {
                await database.ref('users/' + appState.currentUser.uid).update({ email: newValue });
            }
        } catch (err) {
            alert("Error updating information: " + err.message);
        }
    }
}

// ====== LIVE COLOR THEME CODES ======
function selectThemePreset(themeId) {
    appState.theme = themeId;
    applySelectedThemeOnUI(themeId);
}

// Helper to keep CSS visual state updated on demand
function applySelectedThemeOnUI(themeId) {
    const body = document.getElementById("app-body");
    // Strip active theme variations
    body.className = body.className.replace(/theme-[a-z\-]+/g, "");
    body.classList.add(`theme-${themeId}`);
}

// ====== AVATAR PIXEL ART PAINT CANVAS ======
function initSettingsCanvas() {
    appState.gKeyPressCount = 0; 
    const container = document.getElementById("pixel-grid-canvas-container");
    container.innerHTML = "";
    
    const wrapper = document.createElement("div");
    wrapper.className = "grid gap-[1px] bg-gray-800 p-1 rounded-lg";
    wrapper.style.gridTemplateColumns = "repeat(16, minmax(0, 1fr))";
    wrapper.style.width = "140px";
    wrapper.style.height = "140px";

    for (let i = 0; i < 256; i++) {
        const pixel = document.createElement("div");
        pixel.className = "w-full h-full bg-transparent hover:bg-indigo-500/30 cursor-crosshair";
        
        if (appState.currentUser && appState.currentUser.avatarGrid && appState.currentUser.avatarGrid[i]) {
            pixel.style.backgroundColor = appState.currentUser.avatarGrid[i];
            avatarEditorGrid[i] = appState.currentUser.avatarGrid[i];
        } else {
            avatarEditorGrid[i] = null;
        }

        pixel.addEventListener("mousedown", () => paintPixel(i, pixel));
        pixel.addEventListener("mouseenter", (e) => {
            if (e.buttons === 1) paintPixel(i, pixel);
        });
        wrapper.appendChild(pixel);
    }
    container.appendChild(wrapper);

    const palContainer = document.getElementById("avatar-paint-palette");
    palContainer.innerHTML = "";
    paletteColors.forEach(color => {
        const btn = document.createElement("button");
        btn.style.backgroundColor = color;
        btn.className = "w-5 h-5 rounded hover:scale-110 transition-transform";
        btn.onclick = (e) => {
            e.preventDefault();
            appState.avatarPaintColor = color;
            appState.avatarEraserActive = false;
        };
        palContainer.appendChild(btn);
    });
}

function paintPixel(index, element) {
    if (appState.avatarEraserActive) {
        avatarEditorGrid[index] = null;
        element.style.backgroundColor = "transparent";
    } else {
        avatarEditorGrid[index] = appState.avatarPaintColor;
        element.style.backgroundColor = appState.avatarPaintColor;
    }
}

function setAvatarEraser() {
    appState.avatarEraserActive = true;
}

function clearAvatarGrid() {
    avatarEditorGrid.fill(null);
    initSettingsCanvas();
}

document.getElementById("save-profile-btn").onclick = async () => {
    if (!appState.currentUser) return;
    
    const canvas = document.createElement("canvas");
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext("2d");
    
    for (let i = 0; i < 256; i++) {
        if (avatarEditorGrid[i]) {
            const x = i % 16;
            const y = Math.floor(i / 16);
            ctx.fillStyle = avatarEditorGrid[i];
            ctx.fillRect(x, y, 1, 1);
        }
    }
    
    const dataUrl = canvas.toDataURL();
    const statusText = document.getElementById("input-status").value.trim();

    await database.ref('users/' + appState.currentUser.uid).update({
        avatar: dataUrl,
        avatarGrid: avatarEditorGrid,
        status: statusText || "Active Builder!",
        theme: appState.theme
    });

    toggleModal("settings-modal", false);
};

// ====== GLOBAL SENSOR CAPTURING G-KEYS ======
window.addEventListener("keydown", (e) => {
    const settingsModal = document.getElementById("settings-modal");
    if (settingsModal && !settingsModal.classList.contains("hidden")) {
        if (e.key.toLowerCase() === "g") {
            appState.gKeyPressCount++;
            if (appState.gKeyPressCount >= 5) {
                triggerVideoEasterEgg();
            }
        }
    }
});

// ====== SECURE EASTER EGG VIDEO PLAYER SYSTEM ======
function triggerVideoEasterEgg() {
    toggleModal("settings-modal", false);
    stopSandboxMusic();
    
    const eggModal = document.getElementById("horror-egg-modal");
    const videoPlayer = document.getElementById("egg-video-player");
    
    eggModal.classList.remove("hidden");
    
    // Updated: Pointed directly to your custom Discord CDN Link
    videoPlayer.src = "https://cdn.discordapp.com/attachments/1489739985665134592/1527304503169253396/filehorror.mp4.mp4?ex=6a5a2ca9&is=6a58db29&hm=c88f6f990502ad90615fa39c120029b4e47dbe74c06170f4d2c119d88ff5558b&";
    
    videoPlayer.currentTime = 0;
    videoPlayer.load();
    
    const playPromise = videoPlayer.play();
    if (playPromise !== undefined) {
        playPromise.then(() => {
            console.log("Successfully playing the video easter egg!");
        }).catch(err => {
            console.warn("Autoplay block detected. Retrying muted:", err.message);
            videoPlayer.muted = true;
            videoPlayer.play().catch(e => console.error("Playback failed entirely:", e));
        });
    }
    
    const closeBtn = document.getElementById("close-egg-video-btn");
    const closeEasterEgg = () => {
        videoPlayer.pause();
        videoPlayer.currentTime = 0;
        eggModal.classList.add("hidden");
        
        if (appState.currentUser) {
            database.ref('messages/' + appState.activeServerId).push({
                sender: "System Info",
                senderUid: "SERVER_SYSTEM",
                text: `${appState.currentUser.username} just uncovered the secret projection room! 🎬`,
                avatar: "pixil-frame-0.png",
                isSticker: false,
                timestamp: Date.now()
            });
        }
    };

    closeBtn.onclick = closeEasterEgg;
    videoPlayer.onended = closeEasterEgg;
}

// ====== STICKER STUDIO IMAGE PROCESSING ======
function initEmojiStudio() {
    const fileInput = document.getElementById("sticker-file-input");
    const dropZone = document.getElementById("sticker-drop-zone");
    const promptEl = document.getElementById("uploader-prompt");
    const previewContainer = document.getElementById("uploader-preview-container");
    const previewImg = document.getElementById("uploader-preview");
    const clearBtn = document.getElementById("clear-upload-btn");
    const saveBtn = document.getElementById("save-uploaded-sticker-btn");

    appState.selectedStickerBase64 = null;
    previewContainer.classList.add("hidden");
    promptEl.classList.remove("hidden");
    saveBtn.disabled = true;
    saveBtn.classList.add("opacity-50", "cursor-not-allowed");

    dropZone.onclick = (e) => {
        if (e.target !== clearBtn) fileInput.click();
    };

    fileInput.onchange = (e) => {
        processSelectedFile(e.target.files[0]);
    };

    dropZone.ondragover = (e) => {
        e.preventDefault();
        dropZone.classList.add("border-indigo-500");
    };

    dropZone.ondragleave = () => dropZone.classList.remove("border-indigo-500");

    dropZone.ondrop = (e) => {
        e.preventDefault();
        dropZone.classList.remove("border-indigo-500");
        processSelectedFile(e.dataTransfer.files[0]);
    };

    clearBtn.onclick = (e) => {
        e.stopPropagation();
        appState.selectedStickerBase64 = null;
        fileInput.value = "";
        previewImg.src = "";
        previewContainer.classList.add("hidden");
        promptEl.classList.remove("hidden");
        saveBtn.disabled = true;
        saveBtn.classList.add("opacity-50", "cursor-not-allowed");
    };

    function processSelectedFile(file) {
        if (!file || !file.type.startsWith("image/")) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            appState.selectedStickerBase64 = event.target.result;
            previewImg.src = appState.selectedStickerBase64;
            promptEl.classList.add("hidden");
            previewContainer.classList.remove("hidden");
            
            saveBtn.disabled = false;
            saveBtn.classList.remove("opacity-50", "cursor-not-allowed");
        };
        reader.readAsDataURL(file);
    }

    saveBtn.onclick = async () => {
        if (!appState.selectedStickerBase64 || !appState.currentUser) return;

        const currentStickers = appState.currentUser.stickers || [];
        currentStickers.push(appState.selectedStickerBase64);

        await database.ref('users/' + appState.currentUser.uid).update({
            stickers: currentStickers
        });

        toggleModal("emoji-studio-modal", false);
    };
}

function renderStickersBar() {
    const panel = document.getElementById("custom-emoji-list-panel");
    if (!panel) return;
    panel.innerHTML = "";
    
    const stickers = appState.currentUser.stickers || [];
    
    if (stickers.length === 0) {
        panel.innerHTML = `<span class="text-[10px] text-gray-500 italic">No custom stickers loaded. Click ➕ above to upload raw assets!</span>`;
        return;
    }

    stickers.forEach((dataUrl) => {
        const img = document.createElement("img");
        img.src = dataUrl;
        img.className = "w-10 h-10 object-contain cursor-pointer hover:scale-115 transition-transform bg-gray-955 p-1 rounded-lg border border-theme hover:border-indigo-500";
        img.onclick = () => {
            database.ref('messages/' + appState.activeServerId).push({
                sender: appState.currentUser.username,
                senderUid: appState.currentUser.uid,
                text: dataUrl,
                avatar: appState.currentUser.avatar || "",
                isSticker: true,
                timestamp: Date.now()
            });
            toggleStickerTray();
        };
        panel.appendChild(img);
    });
}

// ====== TERRARIA PLATFORMING SANDBOX ENGINE ======
function initPhaserGame() {
    const config = {
        type: Phaser.AUTO,
        width: 600,
        height: 300,
        parent: "game-container",
        physics: {
            default: 'arcade',
            arcade: { 
                gravity: { y: 650 }, 
                debug: false 
            }
        },
        scene: { preload: preload, create: create, update: update }
    };
    phaserGame = new Phaser.Game(config);
}

function preload() {}

function create() {
    gameSceneContext = this;
    this.cursors = this.input.keyboard.createCursorKeys();

    if (!this.textures.exists('character')) {
        const canvasTexture = this.textures.createCanvas('character', 16, 16);
        const ctx = canvasTexture.context;
        ctx.fillStyle = '#ffb703'; 
        ctx.fillRect(2, 4, 12, 12); 
        ctx.fillStyle = '#023047'; 
        ctx.fillRect(4, 6, 8, 4);   
        canvasTexture.refresh();
    }

    if (!this.textures.exists('dirt_tile')) {
        const canvasTexture = this.textures.createCanvas('dirt_tile', 24, 24);
        const ctx = canvasTexture.context;
        ctx.fillStyle = '#78350f'; 
        ctx.fillRect(0, 0, 24, 24);
        ctx.fillStyle = '#15803d'; 
        ctx.fillRect(0, 0, 24, 6);
        canvasTexture.refresh();
    }

    this.platforms = this.physics.add.staticGroup();
    
    for (let x = 0; x < 600; x += 24) {
        this.platforms.create(x + 12, 288, 'dirt_tile');
    }

    const mapLayout = [
        {x: 120, y: 220}, {x: 144, y: 220}, {x: 168, y: 220},
        {x: 320, y: 170}, {x: 344, y: 170}, {x: 368, y: 170},
        {x: 480, y: 110}, {x: 504, y: 110}
    ];
    mapLayout.forEach(b => this.platforms.create(b.x, b.y, 'dirt_tile'));

    this.localPlayer = this.physics.add.sprite(80, 150, 'character');
    this.localPlayer.setScale(2).setTint(0x6366f1);
    this.localPlayer.setCollideWorldBounds(true);
    this.physics.add.collider(this.localPlayer, this.platforms);

    this.localLabel = this.add.text(80, 126, appState.currentUser.username, { 
        font: 'bold 9px sans-serif', 
        fill: '#6366f1' 
    }).setOrigin(0.5);

    resetFirebaseGameSubscription();
}

function resetGameSceneContext() {
    Object.keys(phaserPlayers).forEach(uid => {
        if (phaserPlayers[uid].sprite) phaserPlayers[uid].sprite.destroy();
        if (phaserPlayers[uid].label) phaserPlayers[uid].label.destroy();
    });
    phaserPlayers = {};
    
    if (gameSceneContext) {
        resetFirebaseGameSubscription();
    }
}

function resetFirebaseGameSubscription() {
    database.ref('spatial_positions').off();
    
    database.ref('spatial_positions/' + appState.activeServerId).on('value', (snapshot) => {
        const data = snapshot.val() || {};
        
        Object.keys(phaserPlayers).forEach(uid => {
            if (!data[uid]) {
                if (phaserPlayers[uid].sprite) phaserPlayers[uid].sprite.destroy();
                if (phaserPlayers[uid].label) phaserPlayers[uid].label.destroy();
                delete phaserPlayers[uid];
            }
        });

        Object.keys(data).forEach(uid => {
            if (uid === appState.currentUser.uid) return;

            const pos = data[uid];
            if (!phaserPlayers[uid]) {
                const sprite = gameSceneContext.physics.add.sprite(pos.x, pos.y, 'character');
                sprite.setScale(2).setTint(0x10b981);
                sprite.body.setAllowGravity(false); 
                
                const label = gameSceneContext.add.text(pos.x, pos.y - 24, pos.username, { 
                    font: 'bold 9px sans-serif', 
                    fill: '#10b981' 
                }).setOrigin(0.5);

                phaserPlayers[uid] = { sprite, label };
            } else {
                gameSceneContext.tweens.add({
                    targets: phaserPlayers[uid].sprite,
                    x: pos.x,
                    y: pos.y,
                    duration: 75,
                    ease: 'Linear'
                });
                phaserPlayers[uid].label.x = pos.x;
                phaserPlayers[uid].label.y = pos.y - 24;
            }
        });
    });
}

let lastUpdateSent = 0;

function update() {
    if (!this.localPlayer) return;
    let moved = false;

    const runSpeed = 200;
    const jumpPower = -340;

    if (this.cursors.left.isDown) {
        this.localPlayer.setVelocityX(-runSpeed);
        moved = true;
    } else if (this.cursors.right.isDown) {
        this.localPlayer.setVelocityX(runSpeed);
        moved = true;
    } else {
        this.localPlayer.setVelocityX(0);
    }

    if (this.cursors.up.isDown && this.localPlayer.body.blocked.down) {
        this.localPlayer.setVelocityY(jumpPower);
        moved = true;
    }

    this.localLabel.x = this.localPlayer.x;
    this.localLabel.y = this.localPlayer.y - 24;

    const now = Date.now();
    if (now - lastUpdateSent > 50) {
        database.ref(`spatial_positions/${appState.activeServerId}/${appState.currentUser.uid}`).set({
            x: Math.round(this.localPlayer.x),
            y: Math.round(this.localPlayer.y),
            username: appState.currentUser.username
        });
        lastUpdateSent = now;
    }
}

// ====== SYSTEM CLEANUP ON CLOSE ======
window.addEventListener('beforeunload', () => {
    if (appState.currentUser) {
        database.ref(`spatial_positions/${appState.activeServerId}/${appState.currentUser.uid}`).remove();
        database.ref('users/' + appState.currentUser.uid).update({ online: false });
    }
});

// ====== INTERFACE BUTTONS GLUE ======
document.getElementById("open-settings-btn").onclick = () => {
    toggleModal("settings-modal", true);
    switchSettingsTab("account");
};

document.getElementById("close-settings-btn").onclick = () => {
    toggleModal("settings-modal", false);
};

document.getElementById("open-emoji-studio-btn").onclick = () => {
    toggleModal("emoji-studio-modal", true);
    initEmojiStudio();
};

// ====== SPATIAL SANDBOX / CHAT MODE SWITCH ======
const modeToggleBtn = document.getElementById("mode-toggle-btn");
const textChatView = document.getElementById("text-chat-view");
const spatialGameView = document.getElementById("spatial-game-view");
const gameStatusAlert = document.getElementById("game-status-alert");

modeToggleBtn.onclick = () => {
    const isGameHidden = spatialGameView.classList.contains("hidden");

    if (isGameHidden) {
        spatialGameView.classList.remove("hidden");
        textChatView.classList.add("hidden");
        gameStatusAlert.classList.remove("hidden");
        modeToggleBtn.innerHTML = `<span>💬 Standard Chat</span>`;
        
        if (!phaserGame) {
            initPhaserGame();
        }
        startSandboxMusic();
    } else {
        spatialGameView.classList.add("hidden");
        textChatView.classList.remove("hidden");
        gameStatusAlert.classList.add("hidden");
        modeToggleBtn.innerHTML = `
            <span>🎮 Spatial Sandbox</span>
            <span class="text-[9px] bg-theme-accent/20 text-theme-accent px-1.5 py-0.5 rounded">BETA</span>
        `;
        
        stopSandboxMusic();
        if (appState.currentUser) {
            database.ref(`spatial_positions/${appState.activeServerId}/${appState.currentUser.uid}`).remove();
        }
    }
};
