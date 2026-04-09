const video = document.getElementById('video');
const status = document.getElementById('status');
const btnRegister = document.getElementById('btnRegister');
const labelName = document.getElementById('labelName');

// --- PENTING: GANTI DENGAN URL WEB APP GOOGLE APPS SCRIPT KAMU ---
const URL_GAS = "https://script.google.com/macros/s/AKfycbwd-ZWvaEIwbxwUCchK_6cYK7c1xnqRtqrEugYIrjj3On82kH68Hr_lSoN4u72r7Cxf/exec";

// URL Model AI Publik
const MODEL_URL = 'https://raw.githubusercontent.com/vladmandic/face-api/master/model/';
let labeledFaceDescriptors = [];
let faceMatcher;

async function init() {
    try {
        status.innerText = "Memuat AI & Database Sheets...";
        await Promise.all([
            faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
            faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
            faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
        ]);
        
        await loadDataFromSheets(); // Ambil data dari Google Sheets
        status.innerText = "Sistem & Database Siap!";
        startCamera();
    } catch (e) {
        status.innerText = "Gagal memuat: " + e.message;
        console.error(e);
    }
}

function startCamera() {
    navigator.mediaDevices.getUserMedia({ video: {} })
        .then(stream => { video.srcObject = stream; })
        .catch(err => { status.innerText = "Kamera diblokir browser!"; });
}

// --- FUNGSI 1: DAFTAR WAJAH BARU KE GOOGLE SHEETS ---
btnRegister.addEventListener('click', async () => {
    const name = labelName.value;
    if (!name) return alert("Ketik nama dulu!");

    status.innerText = `Merekam wajah: ${name}...`;
    const detection = await faceapi.detectSingleFace(video).withFaceLandmarks().withFaceDescriptor();

    if (detection) {
        const payload = {
            name: name,
            descriptor: Array.from(detection.descriptor)
        };

        status.innerText = "Mengirim data ke Google Sheets...";

        // Kirim data ke Google Sheets via Fetch API
        try {
            await fetch(URL_GAS, {
                method: 'POST',
                mode: 'no-cors', // Penting untuk Apps Script
                body: JSON.stringify(payload)
            });

            status.innerText = `Sukses! Wajah ${name} tersimpan di Sheets.`;
            labelName.value = "";
            
            // Tunggu sebentar lalu segarkan database lokal
            setTimeout(loadDataFromSheets, 2000);
        } catch (err) {
            status.innerText = "Gagal kirim ke Sheets!";
            console.error(err);
        }
    } else {
        alert("Wajah tidak terdeteksi, coba lagi!");
    }
});

// --- FUNGSI 2: AMBIL DATA DARI GOOGLE SHEETS ---
async function loadDataFromSheets() {
    try {
        const response = await fetch(URL_GAS); // Menjalankan doGet di Apps Script
        const data = await response.json();
        
        if (data.length === 0) return;

        labeledFaceDescriptors = data.map(item => {
            // Ubah kembali string descriptor dari Sheets menjadi Float32Array
            const descArray = new Float32Array(JSON.parse(item.descriptor));
            return new faceapi.LabeledFaceDescriptors(item.name, [descArray]);
        });
        
        faceMatcher = new faceapi.FaceMatcher(labeledFaceDescriptors, 0.6);
        console.log("Database Sheets Dimuat:", data.length, "wajah.");
    } catch (err) {
        console.error("Gagal ambil data Sheets:", err);
    }
}

// --- FUNGSI 3: DETEKSI REAL-TIME ---
video.addEventListener('play', () => {
    const canvas = faceapi.createCanvasFromMedia(video);
    document.querySelector('.video-wrapper').append(canvas);
    const displaySize = { width: video.width, height: video.height };
    faceapi.matchDimensions(canvas, displaySize);

    setInterval(async () => {
        const detections = await faceapi.detectAllFaces(video).withFaceLandmarks().withFaceDescriptors();
        const resizedDetections = faceapi.resizeResults(detections, displaySize);
        canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);

        resizedDetections.forEach(detection => {
            const box = detection.detection.box;
            let label = "Tidak Dikenal";

            if (faceMatcher) {
                const result = faceMatcher.findBestMatch(detection.descriptor);
                label = result.toString();
            }

            const drawBox = new faceapi.draw.DrawBox(box, { label: label });
            drawBox.draw(canvas);
        });
    }, 200);
});

init();