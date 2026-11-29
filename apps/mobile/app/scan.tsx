import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useRef } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/ui';
import { s } from '@/lib/theme';

/** Scan the QR sticker on a charger: charger://qr/<token> */
export default function Scan() {
  const [perm, request] = useCameraPermissions();
  const done = useRef(false);

  if (!perm) return <View style={s.screen} />;
  if (!perm.granted) {
    return (
      <View style={[s.screen, s.pad, { justifyContent: 'center', gap: 12 }]}>
        <Text style={[s.body, { textAlign: 'center' }]}>Allow the camera to scan the QR code on the charger.</Text>
        <Button title="Allow camera" onPress={request} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (done.current) return;
          const m = /^charger:\/\/qr\/([\w-]+)$/.exec(data);
          if (!m) return;
          done.current = true;
          router.replace(`/qr/${m[1]}`);
        }}
      />
      <View style={{ position: 'absolute', bottom: 60, left: 0, right: 0, alignItems: 'center' }}>
        <Text style={{ color: '#fff', fontWeight: '600' }}>Point at the EVShare sticker next to the charger</Text>
      </View>
    </View>
  );
}
