import { Alert, Linking } from "react-native";
import * as ImagePicker from "expo-image-picker";

const QUALITY = 0.8;

const urisFrom = (result: ImagePicker.ImagePickerResult): string[] =>
  result.canceled ? [] : result.assets.map((asset) => asset.uri).filter(Boolean);

/** Opens the camera. Resolves to the new photo's URI, or an empty list if they backed out. */
export async function takePhoto(): Promise<string[]> {
  try {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("Camera is off", "Turn on the camera for Huntly World in your phone's Settings to take a photo.", [
        { text: "Not now", style: "cancel" },
        { text: "Open Settings", onPress: () => void Linking.openSettings() },
      ]);
      return [];
    }
    return urisFrom(await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: QUALITY }));
  } catch (e) {
    console.error("Couldn't take a photo", e);
    Alert.alert("We couldn't open the camera", "Try again, or choose a photo you've already taken.");
    return [];
  }
}

/** Opens the photo library. The system picker only shares what they choose, so no permission is needed. */
export async function choosePhotos(): Promise<string[]> {
  try {
    return urisFrom(
      await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        quality: QUALITY,
      })
    );
  } catch (e) {
    console.error("Couldn't choose photos", e);
    Alert.alert("We couldn't open your photos", "Please try again.");
    return [];
  }
}
