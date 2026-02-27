import {
    auth, db, storage, messaging,
    googleProvider, signInWithPopup,
    collection, doc, setDoc, getDoc, updateDoc, onSnapshot, query, where, orderBy, limit, addDoc, serverTimestamp, getDocs,
    ref, uploadBytes, getDownloadURL,
    getToken, onMessage
} from './firebase-config.js';

// ==================== STATE ====================
let currentUser = null;
let userData = null;
let isOwner = false;
let currentPage = 'home';
let notifications = [];
let animeList = [];
let usersList = [];
let aiContext = { lastTopic: null, userHistory: [] };

// ==================== KONSTANTA ====================
const OWNER_CODE = 'NANIMEX2024';

const aiKnowledge = {
    genres: ['action', 'adventure', 'comedy', 'drama', 'fantasy', 'horror', 'romance', 'sci-fi', 'slice of life'],
    commands: {
        'bantuan': 'List command:\n• cari [genre]\n• info [judul anime]\n• jadwal\n• saldoku\n• levelku\n• riwayat\n• trending',
        'help': 'List command:\n• cari [genre]\n• info [judul]\n• jadwal\n• saldoku\n• levelku\n• riwayat\n• trending',
        'jadwal': 'Jadwal rilis:\nSenin: -\nSelasa: Attack on Titan\nRabu: -\nKamis: Demon Slayer\nJumat: One Piece\nSabtu: Jujutsu Kaisen\nMinggu: -',
        'saldoku': () => `Saldo: Rp ${(userData?.saldo || 0).toLocaleString()}\nCoin: ${userData?.coin || 0}`,
        'levelku': () => `Level ${userData?.level || 1} (${userData?.xp || 0} XP)`,
        'riwayat': 'Cek di Profile > Riwayat Nonton',
        'trending': 'Trending:\n1. Jujutsu Kaisen\n2. One Piece\n3. Demon Slayer\n4. Attack on Titan',
        'halo': 'Halo! Mau cari anime apa?',
        'hi': 'Hi! Ada yang bisa dibantu?'
    }
};

// ==================== INIT ====================
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        const splash = document.getElementById('splash-screen');
        splash.style.opacity = '0';
        setTimeout(() => {
            splash.classList.add('hidden');
            checkAuth();
        }, 500);
    }, 2000);

    requestNotificationPermission();
    
    onMessage(messaging, (payload) => {
        showNotification(payload.notification);
    });
});

// ==================== AUTH ====================
function checkAuth() {
    const saved = localStorage.getItem('nanimeX_user');
    if (saved) {
        currentUser = JSON.parse(saved);
        loadUserData();
        showMainApp();
    } else {
        showAuth();
    }
}

function showAuth() {
    document.getElementById('auth-screen').classList.remove('hidden');
    document.getElementById('main-app').classList.add('hidden');
}

function showMainApp() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('main-app').classList.remove('hidden');
    initApp();
}

window.switchAuth = (type) => {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');
    
    document.getElementById('user-auth').classList.toggle('hidden', type !== 'user');
    document.getElementById('owner-auth').classList.toggle('hidden', type === 'user');
};

window.loginUser = async () => {
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    
    if (!username || !password) {
        alert('Isi username dan password!');
        return;
    }
    
    try {
        const userRef = doc(db, 'users', username);
        const userSnap = await getDoc(userRef);
        
        if (userSnap.exists()) {
            const data = userSnap.data();
            if (data.password === password) {
                currentUser = { uid: username, ...data };
                localStorage.setItem('nanimeX_user', JSON.stringify(currentUser));
                loadUserData();
                showMainApp();
            } else {
                alert('Password salah!');
            }
        } else {
            await setDoc(userRef, {
                username, password,
                level: 1, xp: 0, saldo: 0, coin: 0,
                createdAt: serverTimestamp(),
                history: [], badges: [], border: 'default', banner: 'default'
            });
            currentUser = { uid: username, username, level: 1, xp: 0, saldo: 0, coin: 0 };
            localStorage.setItem('nanimeX_user', JSON.stringify(currentUser));
            loadUserData();
            showMainApp();
        }
    } catch (error) {
        alert('Error: ' + error.message);
    }
};

window.googleLogin = async () => {
    try {
        const result = await signInWithPopup(auth, googleProvider);
        const user = result.user;
        
        const userRef = doc(db, 'users', user.uid);
        const userSnap = await getDoc(userRef);
        
        if (!userSnap.exists()) {
            await setDoc(userRef, {
                username: user.displayName,
                email: user.email,
                photoURL: user.photoURL,
                level: 1, xp: 0, saldo: 0, coin: 0,
                createdAt: serverTimestamp(),
                history: [], badges: [], border: 'default', banner: 'default'
            });
        }
        
        currentUser = { uid: user.uid, ...user };
        localStorage.setItem('nanimeX_user', JSON.stringify(currentUser));
        loadUserData();
        showMainApp();
    } catch (error) {
        alert('Google login error: ' + error.message);
    }
};

window.loginOwner = async () => {
    const username = document.getElementById('owner-username').value;
    const password = document.getElementById('owner-password').value;
    const code = document.getElementById('owner-code').value;
    
    if (code !== OWNER_CODE) {
        alert('Kode owner salah!');
        return;
    }
    
    isOwner = true;
    await window.loginUser();
};

// ==================== USER DATA ====================
async function loadUserData() {
    if (!currentUser) return;
    
    const userId = currentUser.uid || currentUser.username;
    const userRef = doc(db, 'users', userId);
    
    onSnapshot(userRef, (doc) => {
        if (doc.exists()) {
            userData = doc.data();
            updateUI();
        }
    });
    
    loadNotifications();
    loadAnimeList();
    loadFeed();
}

function updateUI() {
    if (!userData) return;
    
    document.getElementById('user-name').textContent = userData.username || 'User';
    document.getElementById('user-level').textContent = userData.level || 1;
    document.getElementById('user-xp').textContent = userData.xp || 0;
    document.getElementById('user-coin').textContent = userData.coin || 0;
    document.getElementById('bank-saldo').textContent = 'Rp ' + (userData.saldo || 0).toLocaleString();
    
    const avatar = document.getElementById('user-avatar');
    avatar.textContent = (userData.username || 'U')[0].toUpperCase();
    
    if (isOwner) {
        document.getElementById('owner-menu').style.display = 'flex';
    }
}

// ==================== NAVIGASI ====================
window.navigate = (page) => {
    document.querySelectorAll('.tab-item').forEach(t => t.classList.remove('active'));
    event.currentTarget.classList.add('active');
    
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(page + '-page').classList.add('active');
    
    const titles = { home: 'Beranda', search: 'Cari', community: 'Komunitas', profile: 'Profile' };
    document.getElementById('page-title').textContent = titles[page];
    
    currentPage = page;
};

// ==================== AI ASISTEN ====================
window.toggleAIChat = () => {
    document.getElementById('ai-panel').classList.toggle('hidden');
};

window.handleAIKeypress = (e) => {
    if (e.key === 'Enter') window.sendAIMessage();
};

window.sendAIMessage = () => {
    const input = document.getElementById('ai-input');
    const message = input.value.trim();
    if (!message) return;
    
    addAIMessage(message, 'user');
    input.value = '';
    
    showAITyping();
    
    setTimeout(() => {
        removeAITyping();
        const response = processAIResponse(message);
        addAIMessage(response, 'bot');
    }, 800);
};

function addAIMessage(text, sender) {
    const container = document.getElementById('ai-messages');
    const div = document.createElement('div');
    div.className = `ai-message ${sender}`;
    div.innerHTML = `<div class="message-bubble">${text.replace(/\n/g, '<br>')}</div>`;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

function showAITyping() {
    const container = document.getElementById('ai-messages');
    const div = document.createElement('div');
    div.className = 'ai-message bot typing';
    div.id = 'ai-typing';
    div.innerHTML = '<div class="message-bubble">...</div>';
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

function removeAITyping() {
    const typing = document.getElementById('ai-typing');
    if (typing) typing.remove();
}

function processAIResponse(message) {
    const lower = message.toLowerCase();
    aiContext.userHistory.push(message);
    
    for (const [cmd, response] of Object.entries(aiKnowledge.commands)) {
        if (lower.includes(cmd)) {
            aiContext.lastTopic = cmd;
            return typeof response === 'function' ? response() : response;
        }
    }
    
    if (lower.includes('cari')) {
        const genre = aiKnowledge.genres.find(g => lower.includes(g));
        if (genre) {
            aiContext.lastTopic = 'genre:' + genre;
            const filtered = animeList.filter(a => a.genre?.toLowerCase().includes(genre));
            if (filtered.length) {
                return `Nemu ${filtered.length} anime ${genre}:\n` + 
                       filtered.slice(0, 3).map(a => `• ${a.title}`).join('\n') +
                       '\n\nKetik "info [judul]" untuk detail.';
            }
            return `Belum ada anime ${genre}.`;
        }
        return 'Genre: ' + aiKnowledge.genres.join(', ');
    }
    
    if (lower.includes('info')) {
        const title = message.replace(/info/i, '').trim();
        const anime = animeList.find(a => a.title.toLowerCase().includes(title.toLowerCase()));
        if (anime) {
            aiContext.lastTopic = 'anime:' + anime.title;
            return `${anime.title}\nGenre: ${anime.genre || '-'}\nEpisode: ${anime.episodes || '-'}\n\n${anime.synopsis || 'Belum ada sinopsis.'}`;
        }
        return 'Anime tidak ditemukan.';
    }
    
    return 'Ketik "bantuan" untuk lihat command yang tersedia.';
}

// ==================== NOTIFIKASI ====================
async function requestNotificationPermission() {
    try {
        const token = await getToken(messaging, {
            vapidKey: 'YOUR_VAPID_KEY_HERE'
        });
        if (token && currentUser) {
            await setDoc(doc(db, 'tokens', currentUser.uid), { token });
        }
    } catch (err) {
        console.log('Notif permission denied');
    }
}

function loadNotifications() {
    if (!currentUser) return;
    
    const notifQuery = query(
        collection(db, 'notifications'),
        where('userId', 'in', [currentUser.uid, 'all']),
        orderBy('timestamp', 'desc'),
        limit(20)
    );
    
    onSnapshot(notifQuery, (snapshot) => {
        notifications = [];
        let unread = 0;
        
        snapshot.forEach(doc => {
            const notif = { id: doc.id, ...doc.data() };
            notifications.push(notif);
            if (!notif.read) unread++;
        });
        
        updateNotifBadge(unread);
        renderNotifications();
    });
}

function updateNotifBadge(count) {
    const badge = document.getElementById('notif-badge');
    badge.textContent = count;
    badge.classList.toggle('show', count > 0);
}

function renderNotifications() {
    const container = document.getElementById('notif-list');
    container.innerHTML = notifications.map(n => `
        <div class="notif-item ${n.read ? '' : 'unread'}" onclick="readNotif('${n.id}')">
            <div class="notif-title">${n.title}</div>
            <div>${n.body}</div>
            <div class="notif-time">${formatTime(n.timestamp)}</div>
        </div>
    `).join('');
}

window.readNotif = async (id) => {
    await updateDoc(doc(db, 'notifications', id), { read: true });
};

window.openNotifPanel = () => {
    document.getElementById('notif-panel').classList.remove('hidden');
};

window.closeNotifPanel = () => {
    document.getElementById('notif-panel').classList.add('hidden');
};

function showNotification(notif) {
    if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(notif.title, {
            body: notif.body,
            icon: '/icon.png'
        });
    }
}

// ==================== ANIME ====================
async function loadAnimeList() {
    const animeQuery = query(collection(db, 'anime'), orderBy('createdAt', 'desc'));
    onSnapshot(animeQuery, (snapshot) => {
        animeList = [];
        snapshot.forEach(doc => {
            animeList.push({ id: doc.id, ...doc.data() });
        });
        renderAnimeList();
    });
}

function renderAnimeList() {
    const container = document.getElementById('latest-anime');
    
    if (animeList.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="grid-column: 1/-1; text-align: center; padding: 40px; color: var(--ios-text-secondary);">
                <p>Belum ada anime</p>
                <small>Owner akan upload segera</small>
            </div>
        `;
        return;
    }
    
    container.innerHTML = animeList.map(anime => `
        <div class="anime-card" onclick="openAnimeDetail('${anime.id}')" style="background: var(--ios-surface); border-radius: 16px; overflow: hidden; cursor: pointer;">
            <div class="anime-poster" style="width: 100%; aspect-ratio: 3/4; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); position: relative;">
                ${anime.thumbnail ? `<img src="${anime.thumbnail}" style="width: 100%; height: 100%; object-fit: cover;">` : ''}
                ${anime.isNew ? '<span style="position: absolute; top: 8px; left: 8px; background: var(--ios-red); color: white; font-size: 11px; font-weight: 700; padding: 4px 8px; border-radius: 6px;">NEW</span>' : ''}
            </div>
            <div style="padding: 12px;">
                <div style="font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${anime.title}</div>
                <div style="font-size: 12px; color: var(--ios-text-secondary);">${anime.episodes || '?'} EPS • ${anime.genre || '-'}</div>
            </div>
        </div>
    `).join('');
}

window.openAnimeDetail = (id) => {
    const anime = animeList.find(a => a.id === id);
    if (!anime) return;
    
    const modal = document.getElementById('anime-detail-modal');
    const content = document.getElementById('anime-detail-content');
    
    content.innerHTML = `
        <div style="text-align: center; margin-bottom: 20px;">
            <div style="width: 150px; height: 200px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 16px; margin: 0 auto 15px; ${anime.thumbnail ? `background-image: url(${anime.thumbnail}); background-size: cover;` : ''}"></div>
            <h2>${anime.title}</h2>
            <p style="color: var(--ios-text-secondary);">${anime.genre} • ${anime.status || 'Ongoing'}</p>
        </div>
        <div style="margin-bottom: 20px;">
            <h3>Sinopsis</h3>
            <p style="line-height: 1.6; color: var(--ios-text-secondary);">${anime.synopsis || 'Belum ada sinopsis.'}</p>
        </div>
        <button class="ios-button" onclick="watchAnime('${anime.id}')">Tonton Sekarang</button>
    `;
    
    modal.classList.remove('hidden');
};

window.watchAnime = (id) => {
    window.closeModal();
    const anime = animeList.find(a => a.id === id);
    
    const modal = document.getElementById('watch-modal');
    const videoContainer = document.getElementById('video-container');
    const episodeList = document.getElementById('episode-list');
    
    if (anime.videoUrl?.includes('youtube')) {
        videoContainer.innerHTML = `<iframe src="${anime.videoUrl}" style="width: 100%; height: 100%; border: none;" allowfullscreen></iframe>`;
    } else {
        videoContainer.innerHTML = `<video controls src="${anime.videoUrl}" style="width: 100%; height: 100%;"></video>`;
    }
    
    const eps = anime.episodesList || [{ number: 1, url: anime.videoUrl }];
    episodeList.innerHTML = eps.map((ep, i) => `
        <button class="episode-btn ${i === 0 ? 'active' : ''}" onclick="switchEpisode('${ep.url}', this)" style="padding: 10px 20px; border: none; background: var(--ios-card); color: var(--ios-text); border-radius: 10px; cursor: pointer; white-space: nowrap;">EP ${ep.number}</button>
    `).join('');
    
    loadComments(id);
    startXPTimer(id);
    
    modal.classList.remove('hidden');
};

window.switchEpisode = (url, btn) => {
    document.querySelectorAll('.episode-btn').forEach(b => {
        b.classList.remove('active');
        b.style.background = 'var(--ios-card)';
    });
    btn.classList.add('active');
    btn.style.background = 'var(--ios-blue)';
    
    const videoContainer = document.getElementById('video-container');
    if (url.includes('youtube')) {
        videoContainer.innerHTML = `<iframe src="${url}" style="width: 100%; height: 100%; border: none;" allowfullscreen></iframe>`;
    } else {
        videoContainer.innerHTML = `<video controls src="${url}" style="width: 100%; height: 100%;"></video>`;
    }
};

function startXPTimer(animeId) {
    let seconds = 0;
    const interval = setInterval(() => {
        seconds++;
        if (seconds % 60 === 0) {
            addXP(10);
        }
    }, 1000);
    
    const modal = document.getElementById('watch-modal');
    const observer = new MutationObserver(() => {
        if (modal.classList.contains('hidden')) {
            clearInterval(interval);
            observer.disconnect();
        }
    });
    observer.observe(modal, { attributes: true });
}

async function addXP(amount) {
    if (!userData) return;
    const newXP = (userData.xp || 0) + amount;
    const newLevel = Math.floor(newXP / 100) + 1;
    
    const userId = currentUser.uid || currentUser.username;
    await updateDoc(doc(db, 'users', userId), {
        xp: newXP,
        level: newLevel
    });
}

function loadComments(animeId) {
    const container = document.getElementById('comment-section');
    container.innerHTML = '<h3 style="margin-bottom: 15px;">Komentar</h3><div style="color: var(--ios-text-secondary);">Fitur komentar coming soon...</div>';
}

window.closeWatch = () => {
    document.getElementById('watch-modal').classList.add('hidden');
};

// ==================== SEARCH ====================
window.openSearch = () => {
    window.navigate('search');
};

window.realtimeSearch = () => {
    const query = document.getElementById('search-input').value.toLowerCase();
    const results = animeList.filter(a => a.title.toLowerCase().includes(query));
    
    document.getElementById('search-anime-results').innerHTML = results.map(a => `
        <div onclick="openAnimeDetail('${a.id}')" style="padding: 15px; border-bottom: 1px solid var(--ios-border); cursor: pointer; display: flex; gap: 15px; align-items: center;">
            <div style="width: 60px; height: 80px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 8px; ${a.thumbnail ? `background-image: url(${a.thumbnail}); background-size: cover;` : ''}"></div>
            <div>
                <div style="font-weight: 600;">${a.title}</div>
                <div style="font-size: 13px; color: var(--ios-text-secondary);">${a.genre}</div>
            </div>
        </div>
    `).join('');
};

window.switchSearchTab = (type) => {
    document.querySelectorAll('.search-tab').forEach(t => t.classList.remove('active'));
    event.target.classList.add('active');
    
    document.getElementById('search-anime-results').classList.toggle('hidden', type !== 'anime');
    document.getElementById('search-user-results').classList.toggle('hidden', type === 'anime');
};

// ==================== COMMUNITY ====================
async function loadFeed() {
    const feedQuery = query(collection(db, 'posts'), orderBy('timestamp', 'desc'), limit(20));
    onSnapshot(feedQuery, (snapshot) => {
        const container = document.getElementById('feed-list');
        container.innerHTML = snapshot.docs.map(doc => {
            const post = doc.data();
            return `
                <div style="background: var(--ios-surface); border-radius: 16px; padding: 20px; margin-bottom: 15px;">
                    <div style="display: flex; align-items: center; gap: 12px; margin-bottom: 15px;">
                        <div style="width: 40px; height: 40px; border-radius: 50%; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); display: flex; align-items: center; justify-content: center; font-weight: 700;">${(post.username || 'U')[0]}</div>
                        <div>
                            <div style="font-weight: 600;">${post.username}</div>
                            <div style="font-size: 12px; color: var(--ios-text-secondary);">${formatTime(post.timestamp)}</div>
                        </div>
                    </div>
                    <div style="margin-bottom: 15px; line-height: 1.5;">${post.content}</div>
                    <div style="display: flex; gap: 20px; color: var(--ios-text-secondary); font-size: 14px;">
                        <div onclick="likePost('${doc.id}')" style="cursor: pointer; ${post.likes?.includes(currentUser?.uid) ? 'color: var(--ios-red);' : ''}">♥ ${post.likes?.length || 0}</div>
                        <div style="cursor: pointer;">💬 ${post.comments?.length || 0}</div>
                    </div>
                </div>
            `;
        }).join('');
    });
}

window.createPost = async () => {
    const content = prompt('Apa yang ingin kamu bagikan?');
    if (!content) return;
    
    await addDoc(collection(db, 'posts'), {
        username: userData.username,
        userId: currentUser.uid || currentUser.username,
        content,
        likes: [],
        comments: [],
        timestamp: serverTimestamp()
    });
};

window.likePost = async (postId) => {
    const postRef = doc(db, 'posts', postId);
    const post = await getDoc(postRef);
    const likes = post.data().likes || [];
    const userId = currentUser.uid || currentUser.username;
    
    if (likes.includes(userId)) {
        await updateDoc(postRef, { likes: likes.filter(id => id !== userId) });
    } else {
        await updateDoc(postRef, { likes: [...likes, userId] });
    }
};

// ==================== SETTINGS & PROFILE ====================
window.openSettings = () => {
    document.getElementById('settings-modal').classList.remove('hidden');
};

window.closeSettings = () => {
    document.getElementById('settings-modal').classList.add('hidden');
};

window.editProfile = () => {
    const newName = prompt('Nama baru:', userData.username);
    if (newName) {
        const userId = currentUser.uid || currentUser.username;
        updateDoc(doc(db, 'users', userId), { username: newName });
    }
};

window.openShop = () => {
    alert(`🛒 TOKO NANIMEX\n\n🎨 Border: 100 coin\n🏳️ Banner: 200 coin\n🏅 Badge RGB: 500 coin\n\n⭐ VIP Bronze: 1.000 coin\n⭐ VIP Silver: 2.500 coin\n⭐ VIP Gold: 5.000 coin\n💎 VIP Diamond: 10.000 coin\n👑 VIP Master: 25.000 coin`);
};

window.manageAccount = () => {
    if (confirm('Hapus akun permanen?')) {
        localStorage.removeItem('nanimeX_user');
        location.reload();
    }
};

window.logout = () => {
    localStorage.removeItem('nanimeX_user');
    location.reload();
};

window.openHistory = () => {
    const history = userData?.history || [];
    alert(history.length ? 'Riwayat:\n' + history.join('\n') : 'Belum ada riwayat nonton');
};

window.openWallet = () => {
    alert(`💳 NANIMEX WALLET\n\n💰 Saldo: Rp ${(userData?.saldo || 0).toLocaleString()}\n🪙 Coin: ${userData?.coin || 0}\n\nFitur topup via QR coming soon`);
};

// ==================== OWNER PANEL ====================
window.openOwnerPanel = () => {
    document.getElementById('owner-panel').classList.remove('hidden');
};

window.closeOwnerPanel = () => {
    document.getElementById('owner-panel').classList.add('hidden');
};

window.uploadAnime = async () => {
    const title = prompt('Judul anime:');
    if (!title) return;
    
    const genre = prompt('Genre:') || '-';
    const episodes = parseInt(prompt('Jumlah episode:')) || 1;
    const synopsis = prompt('Sinopsis:') || '';
    const videoUrl = prompt('URL Video (YouTube/MP4/HLS):') || '';
    
    try {
        await addDoc(collection(db, 'anime'), {
            title, genre, episodes, synopsis, videoUrl,
            status: 'Ongoing',
            isNew: true,
            createdAt: serverTimestamp(),
            uploadedBy: currentUser.uid || currentUser.username
        });
        
        // Auto notif ke semua user
        await addDoc(collection(db, 'notifications'), {
            title: 'Anime Baru! 🎉',
            body: `"${title}" telah ditambahkan!`,
            userId: 'all',
            read: false,
            timestamp: serverTimestamp()
        });
        
        alert('Anime berhasil diupload & notifikasi dikirim!');
    } catch (error) {
        alert('Error: ' + error.message);
    }
};

window.manageEvents = () => {
    const eventName = prompt('Nama event:');
    if (!eventName) return;
    
    addDoc(collection(db, 'notifications'), {
        title: 'Event Dimulai! 🎊',
        body: eventName,
        userId: 'all',
        read: false,
        timestamp: serverTimestamp()
    });
    
    alert('Event broadcasted!');
};

window.editUserLevels = () => {
    const targetUser = prompt('Username user:');
    const newLevel = parseInt(prompt('Level baru:'));
    
    if (targetUser && newLevel) {
        updateDoc(doc(db, 'users', targetUser), { level: newLevel });
        alert('Level diupdate!');
    }
};

// ==================== BROADCAST NOTIFIKASI ====================
window.broadcastNotif = () => {
    document.getElementById('broadcast-modal').classList.remove('hidden');
};

window.closeBroadcast = () => {
    document.getElementById('broadcast-modal').classList.add('hidden');
};

window.sendBroadcast = async () => {
    const title = document.getElementById('broadcast-title').value;
    const body = document.getElementById('broadcast-body').value;
    const target = document.getElementById('broadcast-target').value;
    
    if (!title || !body) {
        alert('Isi judul dan pesan!');
        return;
    }
    
    try {
        await addDoc(collection(db, 'notifications'), {
            title,
            body,
            userId: target === 'all' ? 'all' : target,
            read: false,
            timestamp: serverTimestamp(),
            sentBy: currentUser.uid || currentUser.username
        });
        
        alert('Notifikasi berhasil dikirim ke ' + (target === 'all' ? 'semua user' : target) + '!');
        closeBroadcast();
        
        document.getElementById('broadcast-title').value = '';
        document.getElementById('broadcast-body').value = '';
        
    } catch (error) {
        alert('Gagal kirim: ' + error.message);
    }
};

// ==================== UTILITIES ====================
function formatTime(timestamp) {
    if (!timestamp) return '';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diff = (now - date) / 1000;
    
    if (diff < 60) return 'Baru saja';
    if (diff < 3600) return Math.floor(diff / 60) + ' menit';
    if (diff < 86400) return Math.floor(diff / 3600) + ' jam';
    return Math.floor(diff / 86400) + ' hari';
}

window.closeModal = () => {
    document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden'));
};

function initApp() {
    console.log('✅ NanimeX initialized');
    console.log('🤖 AI Assistant ready');
    console.log('🔔 Notifications ready');
}

// Expose all functions
Object.assign(window, {
    switchAuth, loginUser, googleLogin, loginOwner,
    navigate, toggleAIChat, handleAIKeypress, sendAIMessage,
    openNotifPanel, closeNotifPanel, readNotif,
    openAnimeDetail, watchAnime, switchEpisode,
    openSearch, realtimeSearch, switchSearchTab,
    createPost, likePost,
    openSettings, closeSettings, editProfile, openShop, manageAccount, logout,
    openHistory, openWallet,
    openOwnerPanel, closeOwnerPanel, uploadAnime, manageEvents, editUserLevels, broadcastNotif,
    closeBroadcast, sendBroadcast,
    closeModal
});
