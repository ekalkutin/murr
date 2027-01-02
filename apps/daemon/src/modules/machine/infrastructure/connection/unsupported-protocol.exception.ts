import { ConnectionLost } from './connection-lost.exception.js';

export class UnsupportedProtocol extends ConnectionLost {
  constructor() {
    super('This version of Murr does not match the server');
  }
}
