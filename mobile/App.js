import React, { useState } from 'react';
import { ActivityIndicator, FlatList, SafeAreaView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

const API = process.env.EXPO_PUBLIC_API_URL || 'http://127.0.0.1:8000/api/v1';
const resources = {
  Sessions: 'sessions',
  Attendance: 'attendance',
  Fees: 'fee-records',
  Payments: 'payments',
};

export default function App() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState('Sessions');
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function signIn() {
    setBusy(true); setError('');
    try {
      const response = await fetch(`${API}/auth/token/`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Sign in failed.');
      setToken(data.access);
      const meResponse = await fetch(`${API}/auth/me/`, { headers: { Authorization: `Bearer ${data.access}` } });
      const me = await meResponse.json(); setRole(me.role || '');
      await loadPage('Sessions', data.access);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function loadPage(name, activeToken = token) {
    if (!activeToken) return;
    setPage(name); setBusy(true); setError('');
    try {
      const response = await fetch(`${API}/${resources[name]}/`, { headers: { Authorization: `Bearer ${activeToken}` } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Could not load records.');
      setItems(data.results || data);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  if (!token) return <SafeAreaView style={styles.center}><StatusBar barStyle="light-content"/><View style={styles.login}><Text style={styles.brand}>MIT · STUDENT ERP</Text><Text style={styles.title}>Sign in</Text><TextInput style={styles.input} placeholder="Username" placeholderTextColor="#85827e" autoCapitalize="none" value={username} onChangeText={setUsername}/><TextInput style={styles.input} placeholder="Password" placeholderTextColor="#85827e" secureTextEntry value={password} onChangeText={setPassword}/>{error ? <Text style={styles.error}>{error}</Text> : null}<TouchableOpacity style={styles.primary} onPress={signIn} disabled={busy}><Text style={styles.primaryText}>{busy ? 'Signing in…' : 'Sign in'}</Text></TouchableOpacity></View></SafeAreaView>;

  return <SafeAreaView style={styles.screen}><StatusBar barStyle="dark-content"/><View style={styles.header}><View><Text style={styles.brandDark}>STUDENT ERP</Text><Text style={styles.subtitle}>{role} workspace</Text></View><TouchableOpacity onPress={() => { setToken(''); setItems([]); }}><Text style={styles.signOut}>Sign out</Text></TouchableOpacity></View><View style={styles.tabs}>{Object.keys(resources).map(name => <TouchableOpacity key={name} style={[styles.tab, page === name && styles.activeTab]} onPress={() => loadPage(name)}><Text style={[styles.tabText, page === name && styles.activeTabText]}>{name}</Text></TouchableOpacity>)}</View>{error ? <Text style={styles.error}>{error}</Text> : null}{busy ? <ActivityIndicator color="#ef8722" style={{ marginTop: 40 }}/> : <FlatList data={items} keyExtractor={(item, index) => String(item.id || index)} contentContainerStyle={styles.list} ListEmptyComponent={<Text style={styles.empty}>No {page.toLowerCase()} to show.</Text>} renderItem={({ item }) => <View style={styles.card}><Text style={styles.cardTitle}>{item.topic || item.date || item.status || `${page.slice(0, -1)} #${item.id}`}</Text><Text style={styles.cardBody}>{Object.entries(item).filter(([key]) => !['id', 'marked_by', 'recorded_by'].includes(key)).map(([key, value]) => `${key.replaceAll('_', ' ')}: ${value ?? '—'}`).join('\n')}</Text></View>}/>}</SafeAreaView>;
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: '#f6f5f2' }, center: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#292a2c' }, login: { backgroundColor: '#fff', borderRadius: 20, padding: 24 }, brand: { color: '#ef8722', fontSize: 12, fontWeight: '800', letterSpacing: 1.5 }, brandDark: { color: '#dc7414', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 }, title: { color: '#25282b', fontSize: 28, fontWeight: '800', marginVertical: 22 }, input: { color: '#25282b', borderColor: '#e7e5e1', borderWidth: 1, borderRadius: 9, padding: 13, marginBottom: 12 }, primary: { backgroundColor: '#ef8722', borderRadius: 9, padding: 14, alignItems: 'center', marginTop: 8 }, primaryText: { color: '#fff', fontWeight: '700' }, error: { color: '#a83325', padding: 12 }, header: { padding: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, subtitle: { color: '#7c8287', marginTop: 4, fontSize: 12 }, signOut: { color: '#dc7414', fontWeight: '700' }, tabs: { flexDirection: 'row', paddingHorizontal: 14, gap: 8 }, tab: { paddingVertical: 10, paddingHorizontal: 13, borderRadius: 20, backgroundColor: '#fff' }, activeTab: { backgroundColor: '#fff1df' }, tabText: { color: '#55585a', fontWeight: '600', fontSize: 12 }, activeTabText: { color: '#a95209' }, list: { padding: 16 }, card: { backgroundColor: '#fff', padding: 16, borderRadius: 12, marginBottom: 11, borderColor: '#e7e5e1', borderWidth: 1 }, cardTitle: { color: '#292a2c', fontWeight: '800', fontSize: 15, marginBottom: 8 }, cardBody: { color: '#666b70', lineHeight: 20, fontSize: 12 }, empty: { textAlign: 'center', color: '#7c8287', marginTop: 50 } });
