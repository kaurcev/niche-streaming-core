import { useEffect, useRef, useState } from 'react';
import flvjs from 'flv.js';
import io from 'socket.io-client';
import './Viewer.css';

const CURRENT_HOST = window.location.hostname;
const IS_HTTPS = window.location.protocol === 'https:';

const MEDIA_PORT = '8000';
const CHAT_PORT = '4000';

const SOCKET_URL = IS_HTTPS ? `https://${CURRENT_HOST}` : `http://${CURRENT_HOST}:${CHAT_PORT}`;

const HLS_URL = IS_HTTPS
  ? `https://${CURRENT_HOST}/stream-media/live/stream/index.m3u8`
  : `http://${CURRENT_HOST}:${MEDIA_PORT}/live/stream/index.m3u8`;

const FLV_URL = IS_HTTPS
  ? null
  : `http://${CURRENT_HOST}:${MEDIA_PORT}/live/stream.flv`;

const STREAM_PATH = '/live/stream';

export default function Viewer() {
  const videoRef = useRef(null);
  const chatEndRef = useRef(null);

  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [username, setUsername] = useState('Аноним');
  const [socket, setSocket] = useState(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    if (!window.visualViewport) return;

    const handleResize = () => {
      window.scrollTo(0, 0);
      const layout = document.querySelector('.stream-layout');
      if (layout) {
        layout.style.height = `${window.visualViewport.height}px`;
      }
    };

    window.visualViewport.addEventListener('resize', handleResize);
    window.visualViewport.addEventListener('scroll', handleResize);

    return () => {
      window.visualViewport.removeEventListener('resize', handleResize);
      window.visualViewport.removeEventListener('scroll', handleResize);
    };
  }, []);

  useEffect(() => {
    const s = io(SOCKET_URL);
    s.emit('join', STREAM_PATH);

    s.on('history', (history) => setMessages(history));
    s.on('message', (msg) => setMessages(prev => [...prev, msg]));

    setSocket(s);
    return () => s.disconnect();
  }, []);

  const sendMessage = () => {
    if (inputText.trim() && socket) {
      socket.emit('message', {
        streamPath: STREAM_PATH,
        username: username.trim() || 'Аноним',
        text: inputText.trim()
      });
      setInputText('');
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const hasMediaSource = 'MediaSource' in window && typeof MediaSource === 'function' && FLV_URL !== null;

    if (hasMediaSource) {
      const player = flvjs.createPlayer({
        type: 'flv',
        url: FLV_URL,
        isLive: true,
        hasAudio: true,
        hasVideo: true
      });

      player.attachMediaElement(video);
      player.load();

      player.on(flvjs.Events.ERROR, () => { });

      player.on(flvjs.Events.METADATA_ARRIVED, () => {
        video.play().catch(() => { });
      });

      return () => player.destroy();
    } else {
      video.src = HLS_URL;
      video.play().catch(() => { });

      const onPlaying = () => { };
      const onError = () => { };

      video.addEventListener('playing', onPlaying);
      video.addEventListener('error', onError);

      return () => {
        video.removeEventListener('playing', onPlaying);
        video.removeEventListener('error', onError);
        video.pause();
        video.src = '';
      };
    }
  }, []);

  return (
    <div className="stream-layout">
      <main className="main-content">
        <div className="video-container">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            controls
            className="video-player"
          />
        </div>
      </main>

      <aside className="side-panel">
        <div className="panel-section chat">
          <div className="section-title">ЧАТ ТРАНСЛЯЦИИ</div>

          <div className="chat-messages">
            {messages.map((msg, index) => (
              <div key={msg.id || index} className="chat-message">
                <span className="chat-user">{msg.username}</span>
                <span className="chat-text">: {msg.text}</span>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <div className="chat-input-area">
            <div className="chat-user-row">
              <input
                type="text"
                placeholder="Никнейм"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="chat-name-input"
              />
            </div>
            <div className="chat-message-row">
              <input
                type="text"
                placeholder="Отправить сообщение"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                className="chat-message-input"
              />
              <button onClick={sendMessage} className="chat-send-btn">Чат</button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}