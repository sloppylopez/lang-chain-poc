const socket = new WebSocket('ws://localhost:3000/websocket');

socket.onopen = function (event) {
  console.log('WebSocket connection established');

  // Send a question
  socket.send(JSON.stringify({ question: 'your question here' }));
};

socket.onmessage = function (event) {
  console.log('Message from server:', event.data);
};

socket.onerror = function (error) {
  console.log('WebSocket error:', error);
};

socket.onclose = function (event) {
  console.log('WebSocket connection closed');
};