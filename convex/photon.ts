// Photon: carries the messages between a phone (iMessage or Telegram) and HouseOS. Its component checks each delivery's signature, keeps the
// message, and sends our replies in order. What we say is in chats.ts.
import { PhotonComponent } from '@photon-ai/convex';
import { components, internal } from './_generated/api';

export const photon: PhotonComponent = new PhotonComponent(components.photon, {
  onTurn: internal.chats.respond,
});
