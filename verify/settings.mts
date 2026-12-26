// Is Revyl set up? Opens the Settings of an iOS simulator in the cloud and reads the version there: node verify/settings.mts
import { open } from '@revyl/verify';

const phone = await open('settings');
try {
  await phone.instruction('Open General, then About');
  await phone.validation('The screen shows the operating system version');
  await phone.screenshot({ path: '.verify/settings.png' });
} finally {
  await phone.close();
}
