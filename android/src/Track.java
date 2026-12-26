package app.hush.player.community;

final class Track {
    final String id, title, artist, album, image;
    long duration;
    Track(String id,String title,String artist,String album,String image,long duration){
        this.id=id; this.title=title; this.artist=artist; this.album=album; this.image=image; this.duration=duration;
    }
}
