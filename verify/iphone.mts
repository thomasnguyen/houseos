// The live site on a phone in the cloud: npm run verify:iphone. Revyl opens Safari on an iOS simulator and works the page from the screen alone,
// the way a visitor would, so this needs no selectors. It needs a Revyl login (npx revyl-verify login) and spends free minutes, so CI does not run it.
import { open } from '@revyl/verify';

const SITE = process.env.SITE ?? 'https://determined-okapi-225.convex.site/?showroom';

const phone = await open({ platform: 'ios', app: { bundleId: 'com.apple.mobilesafari' } });
try {
  await phone.openUrl(SITE);
  await phone.instruction('If Safari shows a welcome or tips screen, close it. Wait until the page has finished loading.');
  await phone.validation('A 3D house with furnished rooms is on the screen, with a row of room names under it');
  await phone.screenshot({ path: '.verify/house.png' });

  await phone.instruction('Tap Living room in the row of room names, and wait for the room to open');
  await phone.validation('One furnished living room fills the picture');
  await phone.screenshot({ path: '.verify/room.png' });

  await phone.instruction('Tap Try a sofa');
  await phone.validation('There is a box to paste a link from a shop');
  await phone.instruction('Tap the first example under the box, and wait for the answer. It can take up to a minute.');
  await phone.validation('The page says whether the piece fits the room, and gives its size');
  await phone.screenshot({ path: '.verify/answer.png' });
  console.log('iPhone: the house opens, a room opens, and an example link gets an answer');
} finally {
  await phone.close();
}
