import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import { loginDriver } from '../api/client';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { loginSession } = useAuth();

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Atención', 'Ingresa tu usuario y contraseña de repartidor');
      return;
    }

    setLoading(true);
    try {
      const { token, user } = await loginDriver(email.trim(), password.trim());
      await loginSession(token, user);
    } catch (err: any) {
      Alert.alert('Acceso Denegado', err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <LinearGradient colors={[Colors.gradientStart, Colors.gradientEnd]} style={styles.header}>
        <MaterialCommunityIcons name="moped" size={56} color="#FFF" />
        <Text style={styles.headerTitle}>Solari Repartos</Text>
        <Text style={styles.headerSubtitle}>Plataforma de Logística MarketCloud</Text>
      </LinearGradient>

      <View style={styles.form}>
        <Text style={styles.label}>Correo de Repartidor</Text>
        <TextInput
          style={styles.input}
          placeholder="repartidor@solari.com"
          placeholderTextColor="#999"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />

        <Text style={[styles.label, { marginTop: 16 }]}>Contraseña</Text>
        <TextInput
          style={styles.input}
          placeholder="••••••••"
          placeholderTextColor="#999"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <TouchableOpacity
          style={styles.loginBtn}
          onPress={handleLogin}
          activeOpacity={0.85}
          disabled={loading}
        >
          <LinearGradient colors={[Colors.gradientStart, Colors.gradientEnd]} style={styles.btnGradient}>
            {loading ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <>
                <Text style={styles.btnText}>Iniciar Turno</Text>
                <MaterialCommunityIcons name="arrow-right" size={20} color="#FFF" />
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: { height: 260, justifyContent: 'center', alignItems: 'center', borderBottomLeftRadius: 36, borderBottomRightRadius: 36 },
  headerTitle: { color: '#FFF', fontSize: 24, fontWeight: '700', marginTop: 10 },
  headerSubtitle: { color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 4 },
  form: { padding: 24, marginTop: 10 },
  label: { fontSize: 13, color: Colors.textSecondary, marginBottom: 8, fontWeight: '600' },
  input: { backgroundColor: Colors.card, borderWidth: 1, borderColor: Colors.border, borderRadius: 14, paddingHorizontal: 16, height: 50, color: Colors.textPrimary },
  loginBtn: { marginTop: 24, borderRadius: 14, overflow: 'hidden' },
  btnGradient: { paddingVertical: 15, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  btnText: { color: '#FFF', fontWeight: '700', fontSize: 16 },
});