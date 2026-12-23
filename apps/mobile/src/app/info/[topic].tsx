import { Stack, useLocalSearchParams } from "expo-router";
import { DirectoryScreen, getTopicTitle } from "@/screens/directory-screen";

export default function InfoTopicRoute() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const safeTopic = typeof topic === "string" ? topic : "";

  return (
    <>
      <Stack.Screen options={{ title: getTopicTitle(safeTopic) }} />
      <DirectoryScreen topic={safeTopic} />
    </>
  );
}
