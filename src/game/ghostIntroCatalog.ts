/**
 * Canonical in-game level introduction descriptions for Swamp Ghost characters.
 * Shared directly between live level intro banners (`engine.ts`) and the
 * Ghost Collection Book (`progressionSystem.ts`) so collection entries always
 * display the exact real in-game text without duplication or drift.
 */

export const GHOST_LEVEL_INTRO_DESCRIPTIONS = Object.freeze({
  normal:
    'Normal Hayalet sahnede! Tek dokunuşla yok olur. Korkulacak bir şey yok… Şimdilik!',
  small:
    'Küçük Hayalet geldi! Tek dokunuş yeterli. Boyuna bakıp hafife almayın, yakalanınca hemen kaçar!',
  approacher:
    'Hızlı Hayalet sahnede! Tek dokunuşla yok olur ama çok hızlı hareket eder. Gözünüzü dört açın, bu hayalet yerinde durmayı sevmiyor!',
  tall:
    'Uzun Hayalet geldi! Yok etmek için 2 dokunuş gerekiyor. Çok uzun olduğu için onu kaçırmak biraz zor… ama yine de dikkatli olun!',
  fat:
    'Şişman Hayalet sahnede! 3 dokunuşla yok olur. Biraz dayanıklı, belli ki hayalet mutfağını seviyor!',
  scholar:
    'Bilgin Hayalet sahnede! Normal hayaletlerden daha fazla Puan kazandırır. Onu yakalamak sadece puan değil, biraz da bilgi kazandırır!',
  scary:
    'Korkunç Hayalet ortaya çıktı! İki dokunuşta yok olur. İlk dokunuşta size saldırmaya çalışır, ikinci dokunuşta onu yakalayabilirsiniz. Korkutucu görünse de kontrol sizde!',
  fiery:
    'Ateşli Hayalet geldi! İlk dokunuşta yakalanmaz; sağa veya sola kaçmaya çalışır. Kaçışından sonra ikinci dokunuşu doğru yaparsanız onu yakalayabilirsiniz. Bu hayalet biraz hareketli!',
  prankster:
    'Şakacı Hayalet geldi! İlk ortaya çıktığında size küçük bir oyun oynar, sonra tekrar bataklığa dalar. Gözünüzü ayırmayın; ne zaman geri döneceğini kestirmek kolay değil!',
  wealthy:
    'Zengin Hayalet sahnede! Yakalamayı başarırsanız size 1 ile 4 arasında coin bırakabilir. Ama kesenin ağzı her zaman açık değil; büyük ödüller daha nadir!',
  boss_rare:
    'Büyük karşılaşma başladı! Nadir Hayalet tam 50 dokunuşta yok olur. Her saldırısı 1 hayaletin kaçması kadar tehlikelidir. Saldırılarını durdurun, yoksa kaçan hayalet sayınız artar. Bu sefer şaka yapmıyor!',
  boss_giant:
    'Dev Hayalet bataklıktan yükseliyor! Tam 100 başarılı dokunuşta yenilir. Her saldırısı kaçan hayalet sayacını +1 artırır. Saldırılarına dikkat et ve temponu koru!',
} as const);
