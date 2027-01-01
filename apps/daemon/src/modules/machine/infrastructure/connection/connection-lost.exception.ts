export class ConnectionLost extends Error {
  constructor(message = 'No connection') {
    super(message);
  }
}
