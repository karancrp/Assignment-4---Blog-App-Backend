// console.log(" Test node");
// console.log(" hello ji");
// console.log(" hello world");

// simple node.js server 
const http = require('http');

const server = http.createServer((req,res) =>{
  console.log(req);
}
);

server.listen(3001);