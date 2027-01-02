/** Sends a photo of the phone as it is. `fetch` of React Native cannot send a file by its address. */
export function upload(url: string, token: string, uri: string) {
  return new Promise<{ status: number; text: string }>((done, fail) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.timeout = 60_000;
    request.setRequestHeader('Authorization', `Bearer ${token}`);
    request.setRequestHeader('Content-Type', 'image/jpeg');
    request.onload = () => done({ status: request.status, text: request.responseText });
    request.onerror = request.ontimeout = () => fail(new Error('Not sent'));
    request.send({ uri, type: 'image/jpeg', name: 'photo.jpg' } as never);
  });
}
