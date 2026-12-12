import 'dart:async';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

enum NetworkQuality { offline, cellular, wifi }

class ConnectivityNotifier extends StateNotifier<NetworkQuality> {
  ConnectivityNotifier({Connectivity? connectivity})
      : _connectivity = connectivity ?? Connectivity(),
        super(NetworkQuality.wifi) {
    _init();
  }

  final Connectivity _connectivity;
  StreamSubscription<List<ConnectivityResult>>? _subscription;

  Future<void> _init() async {
    final List<ConnectivityResult> initial =
        await _connectivity.checkConnectivity();
    state = _mapResults(initial);
    _subscription = _connectivity.onConnectivityChanged.listen((
      List<ConnectivityResult> results,
    ) {
      state = _mapResults(results);
    });
  }

  NetworkQuality _mapResults(List<ConnectivityResult> results) {
    if (results.contains(ConnectivityResult.wifi) ||
        results.contains(ConnectivityResult.ethernet)) {
      return NetworkQuality.wifi;
    }
    if (results.contains(ConnectivityResult.mobile)) {
      return NetworkQuality.cellular;
    }
    return NetworkQuality.offline;
  }

  @override
  void dispose() {
    _subscription?.cancel();
    super.dispose();
  }
}

final StateNotifierProvider<ConnectivityNotifier, NetworkQuality>
    connectivityProvider =
    StateNotifierProvider<ConnectivityNotifier, NetworkQuality>(
  (Ref ref) => ConnectivityNotifier(),
);
