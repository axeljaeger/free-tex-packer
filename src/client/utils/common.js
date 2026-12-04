function smartSortImages(f1, f2) {
    let t1 = f1.split('/');
    let t2 = f2.split('/');

    let n1 = t1.pop();
    let n2 = t2.pop();

    const p1 = t1.join('/');
    const p2 = t2.join('/');

    if (p1 === p2) {
        t1 = n1.split('.');
        t2 = n2.split('.');

        if (t1.length > 1) t1.pop();
        if (t2.length > 1) t2.pop();

        n1 = parseInt(t1.join('.'), 10);
        n2 = parseInt(t2.join('.'), 10);

        if (!Number.isNaN(n1) && !Number.isNaN(n2)) {
            if (n1 === n2) return 0;
            return n1 > n2 ? 1 : -1;
        }
    }

    if (f1 === f2) return 0;
    return f1 > f2 ? 1 : -1;
}

module.exports = {
    smartSortImages: smartSortImages,
};
