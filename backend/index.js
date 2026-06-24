const NodeMediaServer = require('node-media-server');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const config = {
  logType: 3,
  rtmp: {
    port: 1935,
    chunk_size: 60000,
    gop_cache: false,
    ping: 30,
    ping_timeout: 60,
    auth: {
      play: false,
      publish: true,
      secret: 'test'
    }
  },
  http: {
    port: 8000,
    allow_origin: '*',
    mediaroot: path.join(__dirname, 'media')
  }
};

const nms = new NodeMediaServer(config);

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const messages = {};

io.on('connection', (socket) => {
  console.log('Новый пользователь чата:', socket.id);

  socket.on('join', (streamPath) => {
    socket.join(streamPath);
    if (messages[streamPath]) {
      socket.emit('history', messages[streamPath]);
    }
    console.log(`${socket.id} присоединился к ${streamPath}`);
  });

  socket.on('message', (data) => {
    const msg = {
      id: Date.now(),
      username: data.username,
      text: data.text,
      time: new Date().toLocaleTimeString()
    };
    if (!messages[data.streamPath]) messages[data.streamPath] = [];
    messages[data.streamPath].push(msg);

    if (messages[data.streamPath].length > 100) {
      messages[data.streamPath].shift();
    }
    io.to(data.streamPath).emit('message', msg);
  });
});

nms.on('postPublish', (id, streamPath, args) => {
  console.log(`Стрим опубликован: ${streamPath}`);
  const streamName = streamPath.split('/').pop();
  const hlsDir = path.join(__dirname, 'media', 'live', streamName);
  if (!fs.existsSync(hlsDir)) {
    fs.mkdirSync(hlsDir, { recursive: true });
  }

  const ffmpegArgs = [
    '-i', `rtmp://localhost:1935${streamPath}`,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-tune', 'zerolatency',
    '-g', '30',
    '-sc_threshold', '0',
    '-c:a', 'aac',
    '-ar', '44100',
    '-b:a', '128k',
    '-f', 'hls',
    '-hls_time', '1',
    '-hls_list_size', '2',
    '-hls_flags', 'delete_segments+program_date_time',
    path.join(hlsDir, 'index.m3u8')
  ];

  const ffmpeg = spawn('/usr/bin/ffmpeg', ffmpegArgs, { stdio: ['ignore', 'pipe', 'pipe'] });

  ffmpeg.stderr.on('data', (data) => {
    console.log(`ffmpeg: ${data}`);
  });
  ffmpeg.on('error', (err) => {
    console.error('Ошибка запуска ffmpeg:', err);
  });
  ffmpeg.on('close', (code) => {
    console.log(`ffmpeg завершился с кодом ${code}`);
  });

  if (!nms.ffmpegProcesses) nms.ffmpegProcesses = {};
  nms.ffmpegProcesses[streamPath] = ffmpeg;
});

nms.on('donePublish', (id, streamPath, args) => {
  console.log(`Стрим завершён: ${streamPath}`);
  if (nms.ffmpegProcesses && nms.ffmpegProcesses[streamPath]) {
    nms.ffmpegProcesses[streamPath].kill();
    delete nms.ffmpegProcesses[streamPath];
  }
});

nms.run();
const CHAT_PORT = 4000;
server.listen(CHAT_PORT, () => {
  console.log(`Чат сервер запущен на порту ${CHAT_PORT}`);
});