import type { Message } from '@charger/api-client';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { io } from 'socket.io-client';
import { accessToken, api, API_URL } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors, s } from '@/lib/theme';

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const list = useRef<FlatList<Message>>(null);

  useEffect(() => {
    api.bookings.messages(id).then(setMessages);
    let socket: ReturnType<typeof io> | undefined;
    accessToken().then((token) => {
      socket = io(`${API_URL}/live`, { auth: { token }, transports: ['websocket'] });
      socket.on('connect', () => socket?.emit('join', id));
      socket.on('message', (m: Message) => setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m])));
    });
    return () => {
      socket?.disconnect();
    };
  }, [id]);

  async function send() {
    if (!text.trim()) return;
    const m = await api.bookings.sendMessage(id, text.trim());
    setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
    setText('');
  }

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <FlatList
        ref={list}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={<Text style={[s.soft, { textAlign: 'center' }]}>No messages yet. Phone numbers and emails are hidden — keep everything in the app.</Text>}
        renderItem={({ item: m }) => {
          const mine = m.senderId === user?.id;
          return (
            <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '85%', backgroundColor: mine ? colors.brand : '#fff', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 }}>
              <Text style={{ color: mine ? '#fff' : colors.ink }}>{m.body}</Text>
            </View>
          );
        }}
      />
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: '#e5ebe8', backgroundColor: '#fff' }}>
        <TextInput style={[s.input, { flex: 1 }]} placeholder="Write a message" value={text} onChangeText={setText} onSubmitEditing={send} returnKeyType="send" />
        <Pressable onPress={send} style={{ backgroundColor: colors.brand, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Send</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
