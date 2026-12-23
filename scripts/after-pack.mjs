// Single afterPack entry (electron-builder resolveFunction only accepts one
// handler — arrays are registered as-is and fail with "handler is not a function").
import stripAsarBrand from './strip-asar-brand.mjs';
import injectLinuxNatives from './inject-linux-natives.mjs';
import silenceAppiconWarnings from './silence-appicon-warnings.mjs';
import verifyPermissionModes from './verify-permission-modes-hook.mjs';

export default async function afterPack(context) {
  await stripAsarBrand(context);
  await injectLinuxNatives(context);
  await silenceAppiconWarnings(context);
  await verifyPermissionModes(context);
}
